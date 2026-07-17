from pydantic import BaseModel, EmailStr
from datetime import datetime


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class JobCreate(BaseModel):
    title: str
    description: str
    required_skills: list[str] = []
    min_experience: float = 0


class JobOut(BaseModel):
    id: str
    title: str
    description: str
    required_skills: list[str]
    min_experience: float
    created_at: datetime
    candidate_count: int = 0

    class Config:
        from_attributes = True


class CandidateOut(BaseModel):
    id: str
    job_id: str
    filename: str
    full_name: str
    email: str
    extracted_skills: list[str]
    experience_years: float
    education: list[str]
    certifications: list[str]
    semantic_score: float
    skill_score: float
    experience_score: float
    education_score: float
    final_score: float
    score_explanation: dict
    missing_skills: list[str]
    bias_flags: list[str]
    status: str

    fraud_risk_score: float = 0
    fraud_flags: list[str] = []
    fraud_report: dict = {}
    hiring_recommendation: dict = {}
    github_username: str = ""

    class Config:
        from_attributes = True


class CandidateUpdate(BaseModel):
    github_username: str | None = None


class ChatMessage(BaseModel):
    job_id: str
    message: str


class ChatResponse(BaseModel):
    reply: str


class InterviewQuestionsRequest(BaseModel):
    candidate_id: str


class EmailGenRequest(BaseModel):
    candidate_id: str
    tone: str = "professional"
    purpose: str = "interview_invite"


# --- Resume Fraud Detection ---

class FraudCheckOut(BaseModel):
    risk_score: float
    flags: list[str]
    report: dict
    narrative: str


# --- Candidate Comparison Dashboard ---

class CompareCandidatesOut(BaseModel):
    candidates: list[CandidateOut]
    skill_overlap: dict
    radar: list[dict]
    narratives: dict[str, dict]


# --- GitHub Profile Analyzer ---

class GithubAnalyzeRequest(BaseModel):
    username: str
    candidate_id: str | None = None
    force_refresh: bool = False


class GithubAnalysisOut(BaseModel):
    id: str
    username: str
    candidate_id: str | None
    data: dict
    ai_summary: str
    created_at: datetime

    class Config:
        from_attributes = True


# --- AI Hiring Recommendation Engine ---

class RecommendationOut(BaseModel):
    probability: float
    decision: str
    confidence: str
    reasoning: str
    factors: dict


# --- AI Hiring Copilot ---

class CopilotTurn(BaseModel):
    role: str  # "user" | "ai"
    text: str


class CopilotChatRequest(BaseModel):
    message: str
    history: list[CopilotTurn] = []


class CopilotChatResponse(BaseModel):
    reply: str
    candidates_considered: list[dict] = []
