"""
Lightweight agent layer.

In the full spec these run as LangGraph nodes with shared state. For this
runnable build each 'agent' is a focused async function with its own prompt
and clearly scoped input/output — same separation of concerns, without the
extra orchestration overhead of a graph runtime for what is fundamentally a
linear pipeline per task.
"""
from app.services.llm_client import generate
from app.db.models import Candidate, Job


async def interview_question_agent(job: Job, candidate: Candidate) -> list[str]:
    system = "You are an expert technical interviewer. Return only a numbered list of questions, nothing else."
    prompt = f"""
Job title: {job.title}
Job description: {job.description[:1500]}
Required skills: {', '.join(job.required_skills)}

Candidate skills: {', '.join(candidate.extracted_skills)}
Candidate experience: {candidate.experience_years} years
Missing skills vs job: {', '.join(candidate.missing_skills)}

Generate 8 interview questions: 3 technical (probing their strongest listed skills),
2 targeting the missing/weak skill areas, 2 behavioral, 1 about a specific project
they likely worked on given their background.
"""
    text = await generate(prompt, system)
    lines = [l.strip(" -") for l in text.splitlines() if l.strip()]
    questions = [l for l in lines if len(l) > 8]
    return questions[:10]


async def email_agent(job: Job, candidate: Candidate, tone: str, purpose: str) -> str:
    system = "You write concise, warm, professional recruiting emails. Return only the email body."
    purpose_map = {
        "interview_invite": "inviting the candidate to a first-round interview",
        "rejection": "politely informing the candidate they were not selected this time, encouraging future applications",
        "offer": "extending a verbal offer and next steps",
        "follow_up": "following up after an interview to check status",
    }
    prompt = f"""
Write an email to {candidate.full_name or 'the candidate'} for the role of {job.title}.
Purpose: {purpose_map.get(purpose, purpose)}
Tone: {tone}
Mention 1-2 specific strengths from their skills: {', '.join(candidate.extracted_skills[:5])}
Keep it under 150 words. Include a subject line as the first line prefixed with 'Subject:'.
"""
    return await generate(prompt, system)


async def skill_gap_agent(job: Job, candidate: Candidate) -> str:
    system = "You are a technical recruiter summarizing skill gaps concisely."
    prompt = f"""
Job requires: {', '.join(job.required_skills)}
Candidate has: {', '.join(candidate.extracted_skills)}
Missing: {', '.join(candidate.missing_skills)}

Write a 3-4 sentence assessment of how significant these gaps are for this specific role,
and whether they look coachable on the job or are likely blockers.
"""
    return await generate(prompt, system)


async def recruiter_chat_agent(job: Job, candidates: list[Candidate], user_message: str) -> str:
    system = "You are a recruiting analytics assistant. Answer using only the candidate data provided. Be concise and specific, citing candidate names and scores."
    roster = "\n".join(
        f"- {c.full_name} | score={c.final_score} | skills={', '.join(c.extracted_skills)} | exp={c.experience_years}y | missing={', '.join(c.missing_skills)}"
        for c in candidates
    ) or "No candidates uploaded yet."
    prompt = f"""
Job: {job.title}
Requirements: {', '.join(job.required_skills)}, min {job.min_experience} yrs experience

Candidate roster:
{roster}

Recruiter question: {user_message}
"""
    return await generate(prompt, system)


async def fraud_narrative_agent(candidate: Candidate, report: dict) -> str:
    system = (
        "You are a careful, fair recruiting compliance analyst. You never accuse anyone of fraud outright — "
        "you describe patterns that merit a closer human look, and you explicitly note innocent explanations "
        "where they exist."
    )
    prompt = f"""
Candidate: {candidate.full_name}
Automated integrity signals detected (rule-based, not proof of wrongdoing):

Skill stuffing: {report['report']['skill_stuffing']['note']}
Timeline: {report['report']['timeline']['note']}
Duplicate content: {report['report']['duplicate_projects']['note']}
Buzzword usage: {report['report']['buzzwords']['note']}

Overall rule-based risk score: {report['risk_score']}/100

Write a 3-5 sentence, balanced explanation for a recruiter: what stands out, why it might matter for this
specific hire, and what a fair next step would be (e.g. ask clarifying questions in the interview) rather
than an assumption of dishonesty.
"""
    return await generate(prompt, system)


async def recommendation_agent(job: Job, candidate: Candidate, factors: dict) -> str:
    system = "You are a hiring committee analyst. Explain a recommendation clearly, citing the specific factors given, in 3-5 sentences."
    prompt = f"""
Job: {job.title} (requires {', '.join(job.required_skills)}, min {job.min_experience} yrs)
Candidate: {candidate.full_name}

Score factors:
- Base fit score: {factors['base_fit_score']}/100
- Fraud-risk penalty applied: -{factors['fraud_penalty']}
- Bias-flag penalty applied: -{factors['bias_penalty']}
- Skill-gap penalty applied: -{factors['skill_gap_penalty']}
- Final success probability: {factors['probability']}%
- Decision: {factors['decision']}
- Confidence: {factors['confidence']} (based on how much resume data was available)
- Missing skills: {', '.join(candidate.missing_skills) or 'none'}
- Fraud flags: {'; '.join(candidate.fraud_flags) or 'none'}

Explain why this decision follows from these factors, and name the single biggest thing that would change
the recommendation (e.g. closing a specific skill gap, or resolving a fraud flag in interview).
"""
    return await generate(prompt, system)


async def comparison_agent(job: Job, candidates: list[Candidate]) -> dict[str, str]:
    system = "You are a recruiting analyst comparing finalists side by side. Be specific and comparative, not generic."
    roster = "\n".join(
        f"- id={c.id} | {c.full_name} | score={round(c.final_score * 100)}% | "
        f"skills={', '.join(c.extracted_skills)} | missing={', '.join(c.missing_skills)} | "
        f"exp={c.experience_years}y | fraud_risk={c.fraud_risk_score}"
        for c in candidates
    )
    prompt = f"""
Job: {job.title}
Requirements: {', '.join(job.required_skills)}

Candidates being compared head-to-head:
{roster}

For EACH candidate, write 2-3 sentences covering their standout strength relative to the others, and their
biggest weakness or risk relative to the others. Respond ONLY as plain text in this exact repeating format,
one block per candidate, no extra commentary:

id: <candidate id>
strengths: <text>
weaknesses: <text>
"""
    text = await generate(prompt, system)
    result: dict[str, dict] = {}
    current_id = None
    for line in text.splitlines():
        line = line.strip()
        if line.lower().startswith("id:"):
            current_id = line.split(":", 1)[1].strip()
            result[current_id] = {"strengths": "", "weaknesses": ""}
        elif line.lower().startswith("strengths:") and current_id:
            result[current_id]["strengths"] = line.split(":", 1)[1].strip()
        elif line.lower().startswith("weaknesses:") and current_id:
            result[current_id]["weaknesses"] = line.split(":", 1)[1].strip()
    return result


async def github_summary_agent(username: str, analysis: dict) -> str:
    system = "You are a technical recruiter assessing an engineer's public GitHub footprint. Be specific, cite real numbers, and be honest about limitations of judging skill from public repos alone."
    top_repos = ", ".join(
        f"{r['name']} ({r['language'] or 'unknown'}, {r['stars']}★, README {r['readme_quality']['score']}/100)"
        for r in analysis["top_repos"][:5]
    ) or "no public repositories"
    languages = ", ".join(f"{lang} ({count} repos)" for lang, count in
                           sorted(analysis["languages"].items(), key=lambda kv: -kv[1])[:6]) or "none detected"
    prompt = f"""
GitHub user: {username}
Bio: {analysis['profile'].get('bio') or 'none'}
Public repos: {analysis['profile']['public_repos']} | Followers: {analysis['profile']['followers']}
Top languages: {languages}
Notable repositories: {top_repos}
Total stars across repos: {analysis['popularity']['total_stars']}
Average README quality score: {analysis['readme_quality']['average_score']}/100

Write a 4-6 sentence technical summary of this profile for a recruiter: primary tech stack, evidence of
real-world impact vs. tutorial/toy projects, documentation habits, and one good interview question this
profile suggests.
"""
    return await generate(prompt, system)


async def copilot_agent(candidates: list[dict], history: list[dict], message: str) -> str:
    system = (
        "You are an AI Hiring Copilot — a conversational assistant for recruiters searching across their "
        "entire candidate database. Always ground recommendations in the roster data provided, cite candidate "
        "names, job titles, and scores, and give clear reasoning for why you recommend someone. If the roster "
        "doesn't contain a good match, say so honestly instead of inventing one."
    )
    roster = "\n".join(
        f"- {c['full_name']} | job={c['job_title']} | score={round(c['final_score'] * 100)}% | "
        f"skills={', '.join(c['extracted_skills'])} | missing={', '.join(c['missing_skills'])} | "
        f"exp={c['experience_years']}y"
        for c in candidates
    ) or "No candidates found matching this query across any of the recruiter's jobs."

    convo = "\n".join(f"{'Recruiter' if t['role'] == 'user' else 'Copilot'}: {t['text']}" for t in history[-8:])

    prompt = f"""
Candidate roster across all open jobs (most relevant to the current question first):
{roster}

Conversation so far:
{convo or '(start of conversation)'}

New recruiter message: {message}

Recommend candidates with clear reasoning tied to the data above, and invite a natural follow-up question.
"""
    return await generate(prompt, system)
