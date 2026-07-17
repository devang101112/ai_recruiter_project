import chromadb
from sentence_transformers import SentenceTransformer
from app.core.config import get_settings

settings = get_settings()

_model: SentenceTransformer | None = None
_client = None


def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer(settings.embedding_model)
    return _model


def get_client():
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
    return _client


def get_collection(job_id: str):
    client = get_client()
    return client.get_or_create_collection(name=f"job_{job_id}")


def embed_text(text: str) -> list[float]:
    model = get_model()
    vector = model.encode(text[:8000], normalize_embeddings=True)
    return vector.tolist()


def upsert_candidate(job_id: str, candidate_id: str, text: str, metadata: dict):
    collection = get_collection(job_id)
    embedding = embed_text(text)
    collection.upsert(ids=[candidate_id], embeddings=[embedding], metadatas=[metadata], documents=[text[:2000]])


def semantic_similarity(job_id: str, jd_text: str, candidate_id: str) -> float:
    collection = get_collection(job_id)
    jd_embedding = embed_text(jd_text)
    result = collection.query(query_embeddings=[jd_embedding], n_results=50, where={"candidate_id": candidate_id})
    if not result["distances"] or not result["distances"][0]:
        return 0.0
    distance = result["distances"][0][0]
    similarity = max(0.0, 1.0 - distance / 2.0)
    return round(similarity, 4)


def query_top_candidates(job_id: str, jd_text: str, n: int = 10):
    collection = get_collection(job_id)
    jd_embedding = embed_text(jd_text)
    return collection.query(query_embeddings=[jd_embedding], n_results=n)
