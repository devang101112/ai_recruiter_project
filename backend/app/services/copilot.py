"""
Retrieval layer for the AI Hiring Copilot.

The existing per-job chat (`app/agents/agents.py::recruiter_chat_agent`) is
scoped to one job's candidate pool via the vector store collection for that
job. The Copilot is deliberately cross-job: a recruiter should be able to ask
"who's our strongest Kubernetes candidate across all open reqs?" without
picking a job first. Since ChromaDB collections here are partitioned per job,
cross-job semantic search would mean querying every collection — instead we
do a lightweight keyword match against structured candidate fields (skills,
title, missing skills) and fall back to top-scored candidates. This keeps
latency low and results explainable, at the cost of true semantic recall;
swapping in a single global collection is the natural upgrade path if you
need fuzzier cross-job matching later.
"""
import re
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.models import Job, Candidate, User

MAX_CANDIDATES_IN_CONTEXT = 25


def _keywords(message: str) -> list[str]:
    tokens = re.findall(r"[a-zA-Z0-9+.#]{3,}", message.lower())
    stopwords = {"the", "and", "for", "who", "are", "with", "has", "have", "does",
                 "any", "our", "candidates", "candidate", "show", "find", "top"}
    return [t for t in tokens if t not in stopwords]


async def gather_candidate_context(db: AsyncSession, user: User, message: str) -> list[dict]:
    jobs_result = await db.execute(select(Job).where(Job.owner_id == user.id))
    jobs = {job.id: job for job in jobs_result.scalars().all()}
    if not jobs:
        return []

    candidates_result = await db.execute(
        select(Candidate).where(Candidate.job_id.in_(jobs.keys())).order_by(Candidate.final_score.desc())
    )
    candidates = candidates_result.scalars().all()

    keywords = _keywords(message)
    matched = []
    if keywords:
        for c in candidates:
            haystack = " ".join(c.extracted_skills or []).lower() + " " + (c.full_name or "").lower()
            haystack += " " + jobs[c.job_id].title.lower()
            if any(kw in haystack for kw in keywords):
                matched.append(c)

    pool = matched if matched else candidates
    pool = pool[:MAX_CANDIDATES_IN_CONTEXT]

    return [
        {
            "id": c.id,
            "full_name": c.full_name,
            "job_title": jobs[c.job_id].title,
            "job_id": c.job_id,
            "final_score": c.final_score,
            "extracted_skills": c.extracted_skills,
            "missing_skills": c.missing_skills,
            "experience_years": c.experience_years,
            "fraud_risk_score": c.fraud_risk_score,
        }
        for c in pool
    ]
