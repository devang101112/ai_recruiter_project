from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.db.database import get_db
from app.db.models import Job, Candidate, User
from app.schemas.schemas import JobCreate, JobOut
from app.api.deps import get_current_user

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.post("", response_model=JobOut)
async def create_job(payload: JobCreate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    job = Job(
        title=payload.title,
        description=payload.description,
        required_skills=[s.lower().strip() for s in payload.required_skills],
        min_experience=payload.min_experience,
        owner_id=user.id,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return JobOut(**job.__dict__, candidate_count=0)


@router.get("", response_model=list[JobOut])
async def list_jobs(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Job).where(Job.owner_id == user.id).order_by(Job.created_at.desc()))
    jobs = result.scalars().all()
    output = []
    for job in jobs:
        count_result = await db.execute(select(func.count()).select_from(Candidate).where(Candidate.job_id == job.id))
        count = count_result.scalar_one()
        output.append(JobOut(**job.__dict__, candidate_count=count))
    return output


@router.get("/{job_id}", response_model=JobOut)
async def get_job(job_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Job).where(Job.id == job_id, Job.owner_id == user.id))
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    count_result = await db.execute(select(func.count()).select_from(Candidate).where(Candidate.job_id == job.id))
    count = count_result.scalar_one()
    return JobOut(**job.__dict__, candidate_count=count)


@router.delete("/{job_id}")
async def delete_job(job_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Job).where(Job.id == job_id, Job.owner_id == user.id))
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    await db.delete(job)
    await db.commit()
    return {"status": "deleted"}
