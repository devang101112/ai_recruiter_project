# AI Recruit Pro

**Intelligent Hiring Powered by Generative AI**

A runnable full-stack recruiting platform: upload a job description, upload resumes,
and get semantically-ranked, explainable candidate scores, AI-generated interview
questions, recruiter emails, skill-gap analysis, basic bias flagging, and a
chat assistant over your candidate pool.

## What's real vs. simplified

This is a genuine, working implementation of the core product — not a mockup. To keep
it buildable and runnable in one pass, a few things from a "sell to enterprises" spec
were scoped down on purpose:

| Area | Spec asked for | This build uses | Why |
|---|---|---|---|
| Async jobs | Celery + Redis | Synchronous processing on upload | Resume parsing/scoring for a batch is fast enough (seconds) without a task queue; adding Celery/Redis/Flower is straightforward to bolt on later if you need background processing for very large batches. |
| AI orchestration | LangGraph multi-agent graph | Discrete async "agent" functions (`app/agents/agents.py`) | Each task (interview Qs, email, chat, skill-gap) is a linear prompt→response call, not a stateful multi-step graph — LangGraph would add orchestration overhead without changing behavior here. Swapping in a real `StateGraph` is a drop-in upgrade if you want branching/looping agent behavior later. |
| Embeddings | `bge-large-en-v1.5` | `bge-small-en-v1.5` | Large is ~1.3GB and slow on CPU; small gives good semantic search quality for this use case and keeps the Docker image and cold-start time reasonable. Change one line in `backend/.env` to upgrade. |
| OCR | Explicit OCR support | PyMuPDF text extraction (handles native-text PDFs) | Scanned/image-only PDFs need a real OCR engine (e.g. Tesseract); wire-up point is `resume_parser.py::extract_text_from_pdf`. |
| Auth roles | Full RBAC | Single `recruiter`/`admin` role field, no permission gating yet | Straightforward to extend — the field exists on the `User` model. |

Everything else — JWT auth, PostgreSQL + SQLAlchemy async ORM, ChromaDB vector storage,
explainable multi-factor scoring, resume parsing, bias flagging, the React dashboard,
dark mode, drag-and-drop upload, charts, skeleton loaders — is fully implemented and wired end-to-end.

## Quick start (Docker — recommended)

```bash
git clone <this project folder>
cd ai-recruit-pro

cp backend/.env.example backend/.env
# Optionally add your Gemini API key to backend/.env (GEMINI_API_KEY=...)
# Without it, AI text-generation endpoints (interview questions, emails, chat,
# skill-gap narrative) return a clearly-labeled placeholder so the UI still works.

docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API docs: http://localhost:8000/docs
- Postgres: localhost:5432 (user/pass: `recruit`/`recruit`)

First run will download the embedding model (~130MB) inside the backend container —
give it a minute the first time you upload a resume.

## Quick start (without Docker)

**Backend**
```bash
cd backend
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# point DATABASE_URL / SYNC_DATABASE_URL at a local Postgres instance you've created
uvicorn app.main:app --reload
```

**Frontend**
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## Getting a Gemini API key

Create one at https://aistudio.google.com/apikey, then set `GEMINI_API_KEY` in `backend/.env`.

## Using it

1. Register an account at `/register`.
2. Create a job posting with a title, full description, required skills, and minimum experience.
3. Drag and drop candidate resumes (PDF) onto the upload zone.
4. Each resume is parsed, embedded, stored in ChromaDB, and scored against the job on 5 weighted
   factors (semantic similarity, skill match, experience, education, certifications) — see
   `backend/app/services/ranking.py` for the exact weights and logic.
5. Click a candidate to see the full score breakdown, generate interview questions, draft a
   recruiter email, or get a written skill-gap analysis.
6. Use "Ask AI Recruiter" on the job page to chat with an assistant that has full visibility
   into that job's ranked candidate roster.

## Project structure

```
ai-recruit-pro/
├── backend/
│   ├── app/
│   │   ├── core/        # config, JWT/password security
│   │   ├── db/          # SQLAlchemy models + async session
│   │   ├── schemas/     # Pydantic request/response models
│   │   ├── services/    # resume parsing, embeddings/ChromaDB, scoring, Gemini client
│   │   ├── agents/      # interview-question / email / skill-gap / chat "agents"
│   │   ├── api/routes/  # auth, jobs, candidates, chat endpoints
│   │   └── main.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── pages/       # Login, Register, Dashboard, JobDetail, CandidateDetail
│   │   ├── components/  # Shell (sidebar), Skeleton loaders, ProtectedRoute
│   │   ├── hooks/       # useAuth, useTheme
│   │   └── api/client.ts
│   └── Dockerfile
└── docker-compose.yml
```

## Extending this into the full enterprise spec

- **Celery + Redis**: move the body of `upload_resumes` in `candidates.py` into a Celery
  task, return a `202` immediately, and poll/stream status via a websocket or polling endpoint.
- **LangGraph**: replace `app/agents/agents.py` functions with `StateGraph` nodes sharing a
  typed state object — useful once agents need to call each other (e.g. ranking agent
  triggers skill-gap agent triggers email agent automatically).
- **spaCy NER**: swap the regex-based skill/education extraction in `resume_parser.py` for a
  trained NER pipeline for higher accuracy on messier resumes.
- **OCR**: add `pytesseract` + `pdf2image`, and in `extract_text_from_pdf`, fall back to OCR
  when native text extraction returns near-empty text.

## Enterprise extensions (added on top of the original build)

Five new modules were added without touching any existing endpoint's request/response shape:

| Module | Backend | Frontend |
|---|---|---|
| AI Hiring Copilot | `services/copilot.py`, `agents.py::copilot_agent`, `api/routes/copilot.py` | `pages/Copilot.tsx` (sidebar → "Hiring Copilot") |
| Resume Fraud Detection | `services/fraud_detection.py`, `agents.py::fraud_narrative_agent` | "Fraud Risk" tab on the candidate page |
| Candidate Comparison Dashboard | `agents.py::comparison_agent`, `GET /api/candidates/compare` | Select 2-4 candidates on a job page → `pages/Compare.tsx`, PDF export |
| GitHub Profile Analyzer | `services/github_analyzer.py`, `agents.py::github_summary_agent`, `api/routes/github.py` | `pages/GithubAnalyzer.tsx` (sidebar), or "GitHub" tab on a candidate |
| AI Hiring Recommendation Engine | `services/hiring_recommendation.py`, `agents.py::recommendation_agent` | "Recommendation" tab on the candidate page |

**Existing database?** New `Candidate` columns (`fraud_risk_score`, `fraud_flags`, `fraud_report`,
`hiring_recommendation`, `github_username`) and the new `github_analyses` table are picked up
automatically by `Base.metadata.create_all` on a **fresh** database — but `create_all` never alters
tables that already exist. If you already have data in Postgres from before this change, either:

```bash
# Option A — wipe and recreate (fine for dev data)
docker compose down -v && docker compose up --build

# Option B — keep your data, patch the schema by hand
docker compose exec db psql -U recruit -d recruit_pro -c "
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS fraud_risk_score FLOAT DEFAULT 0;
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS fraud_flags JSON DEFAULT '[]';
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS fraud_report JSON DEFAULT '{}';
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS hiring_recommendation JSON DEFAULT '{}';
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS github_username VARCHAR DEFAULT '';
CREATE TABLE IF NOT EXISTS github_analyses (
  id VARCHAR PRIMARY KEY,
  owner_id VARCHAR REFERENCES users(id),
  candidate_id VARCHAR REFERENCES candidates(id),
  username VARCHAR,
  data JSON,
  ai_summary TEXT,
  created_at TIMESTAMP
);
"
```

Optionally add `GITHUB_TOKEN` to `backend/.env` (a scopeless fine-grained PAT) to raise the GitHub
Profile Analyzer's rate limit from 60 to 5000 requests/hour.
