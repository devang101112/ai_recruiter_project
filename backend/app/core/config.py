
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore"
    )

    app_name: str = "AI Recruit Pro"
    environment: str = "development"

    database_url: str = "postgresql+asyncpg://recruit:recruit@db:5432/recruit_pro"
    sync_database_url: str = "postgresql://recruit:recruit@db:5432/recruit_pro"

    jwt_secret: str = "change-this-secret-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    gemini_api_key: str = ""
    gemini_model: str = "gemini-1.5-flash"

    embedding_model: str = "BAAI/bge-small-en-v1.5"
    chroma_persist_dir: str = "/app/chroma_store"
    upload_dir: str = "/app/uploads"

    github_token: str = ""

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000"
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
