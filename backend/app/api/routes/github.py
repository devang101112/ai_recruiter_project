from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.database import get_db
from app.db.models import GithubAnalysis, Candidate, User
from app.schemas.schemas import GithubAnalyzeRequest, GithubAnalysisOut
from app.api.deps import get_current_user
from app.services.github_analyzer import analyze_github_profile, GithubUserNotFound, GithubRateLimited
from app.agents.agents import github_summary_agent
from app.api.routes.candidates import _load_candidate_and_job

router = APIRouter(prefix="/api/github", tags=["github"])

CACHE_TTL = timedelta(hours=6)


@router.post("/analyze", response_model=GithubAnalysisOut)
async def analyze(payload: GithubAnalyzeRequest, db: AsyncSession = Depends(get_db),
                   user: User = Depends(get_current_user)):
    username = payload.username.strip().lstrip("@")
    if not username:
        raise HTTPException(status_code=400, detail="GitHub username is required.")

    if payload.candidate_id:
        # Confirms the candidate belongs to this recruiter, and keeps the profile linked to it.
        candidate, _ = await _load_candidate_and_job(payload.candidate_id, db, user)
        candidate.github_username = username

    if not payload.force_refresh:
        cached_result = await db.execute(
            select(GithubAnalysis)
            .where(GithubAnalysis.owner_id == user.id, GithubAnalysis.username == username)
            .order_by(GithubAnalysis.created_at.desc())
        )
        cached = cached_result.scalars().first()
        if cached and datetime.utcnow() - cached.created_at < CACHE_TTL:
            if payload.candidate_id and cached.candidate_id != payload.candidate_id:
                cached.candidate_id = payload.candidate_id
                await db.commit()
                await db.refresh(cached)
            return cached

    try:
        data = await analyze_github_profile(username)
    except GithubUserNotFound:
        raise HTTPException(status_code=404, detail=f"No GitHub user found with username '{username}'.")
    except GithubRateLimited as e:
        raise HTTPException(status_code=429, detail=str(e))

    summary = await github_summary_agent(username, data)

    record = GithubAnalysis(
        owner_id=user.id,
        candidate_id=payload.candidate_id,
        username=username,
        data=data,
        ai_summary=summary,
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)

    if payload.candidate_id:
        await db.commit()

    return record


@router.get("/analysis/{username}", response_model=GithubAnalysisOut)
async def get_cached_analysis(username: str, db: AsyncSession = Depends(get_db),
                               user: User = Depends(get_current_user)):
    result = await db.execute(
        select(GithubAnalysis)
        .where(GithubAnalysis.owner_id == user.id, GithubAnalysis.username == username.lstrip("@"))
        .order_by(GithubAnalysis.created_at.desc())
    )
    record = result.scalars().first()
    if not record:
        raise HTTPException(status_code=404, detail="No analysis found for this username yet — run /analyze first.")
    return record
