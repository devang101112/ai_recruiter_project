import httpx
from app.core.config import get_settings

settings = get_settings()

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


async def generate(prompt: str, system: str = "") -> str:
    if not settings.gemini_api_key:
        return ("[Gemini API key not configured] Set GEMINI_API_KEY in backend/.env to enable "
                "live AI generation. Here is a placeholder response so the UI keeps working:\n\n"
                + prompt[:400])

    payload: dict = {"contents": [{"parts": [{"text": prompt}]}]}
    if system:
        payload["systemInstruction"] = {"parts": [{"text": system}]}

    try:
        async with httpx.AsyncClient(timeout=40) as client:
            response = await client.post(
                f"{GEMINI_API_BASE}/{settings.gemini_model}:generateContent",
                params={"key": settings.gemini_api_key},
                json=payload,
            )
            response.raise_for_status()
        parts = response.json()["candidates"][0]["content"]["parts"]
        return "".join(part.get("text", "") for part in parts).strip()
    except (httpx.HTTPError, KeyError, IndexError) as exc:
        return f"[Gemini request failed: {exc}]"
