from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.database import get_db
from app.db.models import Job, Candidate, User
from app.schemas.schemas import ChatMessage, ChatResponse
from app.api.deps import get_current_user
from app.agents.agents import recruiter_chat_agent

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(payload: ChatMessage, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    job_result = await db.execute(select(Job).where(Job.id == payload.job_id, Job.owner_id == user.id))
    job = job_result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    candidates_result = await db.execute(select(Candidate).where(Candidate.job_id == job.id))
    candidates = candidates_result.scalars().all()

    reply = await recruiter_chat_agent(job, candidates, payload.message)
    return ChatResponse(reply=reply)
