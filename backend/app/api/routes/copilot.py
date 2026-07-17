from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.database import get_db
from app.db.models import User
from app.schemas.schemas import CopilotChatRequest, CopilotChatResponse
from app.api.deps import get_current_user
from app.services.copilot import gather_candidate_context
from app.agents.agents import copilot_agent

router = APIRouter(prefix="/api/copilot", tags=["copilot"])


@router.post("/chat", response_model=CopilotChatResponse)
async def copilot_chat(payload: CopilotChatRequest, db: AsyncSession = Depends(get_db),
                        user: User = Depends(get_current_user)):
    candidates = await gather_candidate_context(db, user, payload.message)
    history = [turn.model_dump() for turn in payload.history]
    reply = await copilot_agent(candidates, history, payload.message)
    return CopilotChatResponse(reply=reply, candidates_considered=candidates)
