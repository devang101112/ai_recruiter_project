from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.db.database import engine, Base
from app.api.routes import auth, jobs, candidates, chat, github, copilot

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Log DB host/db to confirm connection string at runtime (mask password).
    # Helps debug "registration failed" due to misconfigured DATABASE_URL.
    db_url = settings.database_url
    safe_db_url = db_url
    if "@" in db_url and ":" in db_url.split("@", 1)[0]:
        # postgresql+asyncpg://user:pass@host:port/db
        prefix, rest = db_url.split("@", 1)
        user_part = prefix.split(":", 1)[0]
        safe_db_url = f"{user_part}:***@{rest}"

    import logging
    logging.getLogger("uvicorn.error").info(f"Using database_url={safe_db_url}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield



app = FastAPI(title=settings.app_name, lifespan=lifespan)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(jobs.router)
app.include_router(candidates.router)
app.include_router(chat.router)
app.include_router(github.router)
app.include_router(copilot.router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "app": settings.app_name}
