
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.db.database import engine, Base
from app.api.routes import auth, jobs, candidates, chat, github, copilot

settings = get_settings()
logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Connecting to PostgreSQL database...")

    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        logger.info("Database connected and tables initialized successfully.")

    except Exception:
        logger.exception("Database connection or initialization failed.")
        raise

    yield

    await engine.dispose()
    logger.info("Database connection closed.")


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan
)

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
    return {
        "status": "ok",
        "app": settings.app_name
    }
