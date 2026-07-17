from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from jose import jwt, JWTError
from app.core.config import get_settings

settings = get_settings()
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(raw: str) -> str:
    # bcrypt only uses the first 72 bytes. If the backend bcrypt library raises
    # "password cannot be longer than 72 bytes", trim deterministically.
    raw_trimmed = raw.encode("utf-8")[:72].decode("utf-8", errors="ignore")
    return pwd_ctx.hash(raw_trimmed)



def verify_password(raw: str, hashed: str) -> bool:
    raw_trimmed = raw.encode("utf-8")[:72].decode("utf-8", errors="ignore")
    return pwd_ctx.verify(raw_trimmed, hashed)



def create_access_token(subject: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> str | None:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return payload.get("sub")
    except JWTError:
        return None
