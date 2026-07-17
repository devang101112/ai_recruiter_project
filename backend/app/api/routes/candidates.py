import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.database import get_db
from app.db.models import Job, Candidate, User
from app.schemas.schemas import (
    CandidateOut, InterviewQuestionsRequest, EmailGenRequest, CandidateUpdate,
    FraudCheckOut, RecommendationOut, CompareCandidatesOut,
)
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.services.resume_parser import parse_resume
from app.services.vector_store import upsert_candidate
from app.services.ranking import compute_full_score, detect_bias_flags
from app.services.fraud_detection import compute_fraud_report
from app.services.hiring_recommendation import compute_recommendation_factors
from app.agents.agents import (
    interview_question_agent, email_agent, skill_gap_agent,
    fraud_narrative_agent, recommendation_agent, comparison_agent,
)

router = APIRouter(prefix="/api", tags=["candidates"])
settings = get_settings()


async def _get_owned_job(job_id: str, db: AsyncSession, user: User) -> Job:
    result = await db.execute(select(Job).where(Job.id == job_id, Job.owner_id == user.id))
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.post("/jobs/{job_id}/candidates", response_model=list[CandidateOut])
async def upload_resumes(job_id: str, files: list[UploadFile] = File(...),
                          db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    job = await _get_owned_job(job_id, db, user)
    os.makedirs(settings.upload_dir, exist_ok=True)

    created = []
    for upload in files:
        if not upload.filename.lower().endswith(".pdf"):
            continue
        disk_name = f"{uuid.uuid4()}_{upload.filename}"
        disk_path = os.path.join(settings.upload_dir, disk_name)
        content = await upload.read()
        with open(disk_path, "wb") as f:
            f.write(content)

        parsed = parse_resume(disk_path, fallback_name=upload.filename.rsplit(".", 1)[0])
        candidate = Candidate(
            job_id=job.id,
            filename=upload.filename,
            full_name=parsed["full_name"],
            email=parsed["email"],
            raw_text=parsed["raw_text"],
            extracted_skills=parsed["extracted_skills"],
            experience_years=parsed["experience_years"],
            education=parsed["education"],
            certifications=parsed["certifications"],
            bias_flags=detect_bias_flags(parsed["raw_text"]),
            status="parsed",
        )
        db.add(candidate)
        await db.flush()

        upsert_candidate(job.id, candidate.id, parsed["raw_text"], {"candidate_id": candidate.id, "filename": upload.filename})

        score = compute_full_score(job, candidate)
        for key, value in score.items():
            setattr(candidate, key, value)

        fraud = compute_fraud_report(candidate.extracted_skills, candidate.raw_text)
        candidate.fraud_risk_score = fraud["risk_score"]
        candidate.fraud_flags = fraud["flags"]
        candidate.fraud_report = fraud["report"]

        candidate.hiring_recommendation = compute_recommendation_factors(candidate)

        candidate.status = "scored"

        created.append(candidate)

    await db.commit()
    for c in created:
        await db.refresh(c)
    return created


@router.get("/jobs/{job_id}/candidates", response_model=list[CandidateOut])
async def list_candidates(job_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    job = await _get_owned_job(job_id, db, user)
    result = await db.execute(select(Candidate).where(Candidate.job_id == job.id).order_by(Candidate.final_score.desc()))
    return result.scalars().all()


@router.get("/candidates/compare", response_model=CompareCandidatesOut)
async def compare_candidates(ids: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Candidate Comparison Dashboard. `ids` is a comma-separated list of 2-4 candidate ids.
    NOTE: this route is deliberately declared before `/candidates/{candidate_id}` — FastAPI/Starlette
    matches routes in registration order, so a static path like `/compare` must come first or it would
    be swallowed by the `{candidate_id}` path parameter below."""
    candidate_ids = [c.strip() for c in ids.split(",") if c.strip()]
    if len(candidate_ids) < 2 or len(candidate_ids) > 4:
        raise HTTPException(status_code=400, detail="Provide between 2 and 4 candidate ids to compare.")

    candidates = []
    job = None
    for cid in candidate_ids:
        candidate, candidate_job = await _load_candidate_and_job(cid, db, user)
        candidates.append(candidate)
        job = candidate_job  # all candidates being compared should belong to the same job

    all_skills = sorted({s for c in candidates for s in c.extracted_skills})
    skill_overlap = {
        skill: [c.full_name for c in candidates if skill in c.extracted_skills]
        for skill in all_skills
    }
    # keep only skills shared by 2+ candidates — the interesting overlap signal
    skill_overlap = {k: v for k, v in skill_overlap.items() if len(v) >= 2}

    radar = [
        {
            "candidate": c.full_name,
            "semantic": round(c.semantic_score * 100),
            "skills": round(c.skill_score * 100),
            "experience": round(c.experience_score * 100),
            "education": round(c.education_score * 100),
            "overall": round(c.final_score * 100),
        }
        for c in candidates
    ]

    narratives = await comparison_agent(job, candidates)

    return CompareCandidatesOut(
        candidates=candidates,
        skill_overlap=skill_overlap,
        radar=radar,
        narratives=narratives,
    )


@router.get("/candidates/{candidate_id}", response_model=CandidateOut)
async def get_candidate(candidate_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Candidate).where(Candidate.id == candidate_id))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    await _get_owned_job(candidate.job_id, db, user)
    return candidate


async def _load_candidate_and_job(candidate_id: str, db: AsyncSession, user: User):
    result = await db.execute(select(Candidate).where(Candidate.id == candidate_id))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    job = await _get_owned_job(candidate.job_id, db, user)
    return candidate, job


@router.post("/candidates/interview-questions")
async def generate_interview_questions(payload: InterviewQuestionsRequest, db: AsyncSession = Depends(get_db),
                                        user: User = Depends(get_current_user)):
    candidate, job = await _load_candidate_and_job(payload.candidate_id, db, user)
    questions = await interview_question_agent(job, candidate)
    return {"questions": questions}


@router.post("/candidates/generate-email")
async def generate_email(payload: EmailGenRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    candidate, job = await _load_candidate_and_job(payload.candidate_id, db, user)
    email_text = await email_agent(job, candidate, payload.tone, payload.purpose)
    return {"email": email_text}


@router.get("/candidates/{candidate_id}/skill-gap")
async def get_skill_gap(candidate_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    candidate, job = await _load_candidate_and_job(candidate_id, db, user)
    narrative = await skill_gap_agent(job, candidate)
    return {"missing_skills": candidate.missing_skills, "narrative": narrative}


@router.patch("/candidates/{candidate_id}", response_model=CandidateOut)
async def update_candidate(candidate_id: str, payload: CandidateUpdate, db: AsyncSession = Depends(get_db),
                            user: User = Depends(get_current_user)):
    candidate, _ = await _load_candidate_and_job(candidate_id, db, user)
    if payload.github_username is not None:
        candidate.github_username = payload.github_username.strip().lstrip("@")
    await db.commit()
    await db.refresh(candidate)
    return candidate


@router.get("/candidates/{candidate_id}/fraud-check", response_model=FraudCheckOut)
async def fraud_check(candidate_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Resume Fraud Detection. Risk score/flags are computed at upload time (fast, rule-based);
    this endpoint additionally generates a human-readable narrative on demand."""
    candidate, _ = await _load_candidate_and_job(candidate_id, db, user)
    if not candidate.fraud_report:
        fraud = compute_fraud_report(candidate.extracted_skills, candidate.raw_text)
        candidate.fraud_risk_score = fraud["risk_score"]
        candidate.fraud_flags = fraud["flags"]
        candidate.fraud_report = fraud["report"]
        await db.commit()
        await db.refresh(candidate)

    narrative = await fraud_narrative_agent(candidate, {
        "risk_score": candidate.fraud_risk_score,
        "report": candidate.fraud_report,
    })
    return FraudCheckOut(
        risk_score=candidate.fraud_risk_score,
        flags=candidate.fraud_flags,
        report=candidate.fraud_report,
        narrative=narrative,
    )


@router.get("/candidates/{candidate_id}/recommendation", response_model=RecommendationOut)
async def get_recommendation(candidate_id: str, db: AsyncSession = Depends(get_db),
                              user: User = Depends(get_current_user)):
    """AI Hiring Recommendation Engine. Factors/decision are deterministic and computed at upload
    time; this endpoint (re)computes them fresh and adds an LLM-generated explanation."""
    candidate, job = await _load_candidate_and_job(candidate_id, db, user)
    factors = compute_recommendation_factors(candidate)
    candidate.hiring_recommendation = factors
    await db.commit()

    reasoning = await recommendation_agent(job, candidate, factors)
    return RecommendationOut(
        probability=factors["probability"],
        decision=factors["decision"],
        confidence=factors["confidence"],
        reasoning=reasoning,
        factors=factors,
    )

