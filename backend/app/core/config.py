from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    app_name: str = "AI Recruit Pro"
    environment: str = "development"

    # Ensure these fields always bind to the intended environment variables.
    # This avoids relying on implicit casing/field-name mapping.
    database_url: str = "postgresql+asyncpg://recruit:recruit@db:5432/recruit_pro"
    sync_database_url: str = "postgresql://recruit:recruit@db:5432/recruit_pro"



    jwt_secret: str = "change-this-secret-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24

    gemini_api_key: str = ""
    gemini_model: str = "gemini-1.5-flash"

    embedding_model: str = "BAAI/bge-small-en-v1.5"
    chroma_persist_dir: str = "/app/chroma_store"
    upload_dir: str = "/app/uploads"

    # Optional: raises GitHub API rate limit from 60/hr (unauthenticated) to 5000/hr.
    # Create a fine-grained personal access token with no scopes (public data only).
    github_token: str = ""

    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"]

    class Config:
        env_file = ".env"
        # allow values from environment variables like DATABASE_URL
        case_sensitive = False



@lru_cache
def get_settings() -> Settings:
    return Settings()
