from app.services.vector_store import semantic_similarity

WEIGHTS = {
    "semantic": 0.35,
    "skills": 0.30,
    "experience": 0.20,
    "education": 0.10,
    "certifications": 0.05,
}


def score_skills(candidate_skills: list[str], required_skills: list[str]) -> tuple[float, list[str]]:
    if not required_skills:
        return 1.0, []
    required_lower = [s.lower() for s in required_skills]
    candidate_lower = set(s.lower() for s in candidate_skills)
    matched = [s for s in required_lower if s in candidate_lower]
    missing = [s for s in required_lower if s not in candidate_lower]
    score = len(matched) / len(required_lower)
    return round(score, 4), missing


def score_experience(candidate_years: float, min_years: float) -> float:
    if min_years <= 0:
        return 1.0
    if candidate_years >= min_years:
        bonus = min(1.0, (candidate_years - min_years) / max(min_years, 1) * 0.2)
        return round(min(1.0, 0.8 + bonus), 4)
    return round(max(0.0, candidate_years / min_years) * 0.8, 4)


def score_education(education: list[str]) -> float:
    if not education:
        return 0.3
    ranking = {"PHD": 1.0, "MTECH": 0.9, "MS": 0.9, "MSC": 0.85, "MBA": 0.85,
               "BTECH": 0.75, "BE": 0.75, "BACHELOR": 0.7, "BSC": 0.65}
    best = 0.5
    for e in education:
        key = e.replace(" ", "").replace(".", "")
        for pattern, val in ranking.items():
            if pattern in key:
                best = max(best, val)
    return round(best, 4)


def score_certifications(certs: list[str]) -> float:
    return round(min(1.0, len(certs) * 0.25), 4)


def compute_full_score(job, candidate) -> dict:
    semantic = semantic_similarity(job.id, job.description, candidate.id)
    skill_sc, missing = score_skills(candidate.extracted_skills, job.required_skills)
    exp_sc = score_experience(candidate.experience_years, job.min_experience)
    edu_sc = score_education(candidate.education)
    cert_sc = score_certifications(candidate.certifications)

    final = (
        semantic * WEIGHTS["semantic"]
        + skill_sc * WEIGHTS["skills"]
        + exp_sc * WEIGHTS["experience"]
        + edu_sc * WEIGHTS["education"]
        + cert_sc * WEIGHTS["certifications"]
    )

    explanation = {
        "semantic_similarity": {"score": semantic, "weight": WEIGHTS["semantic"],
                                 "note": "How closely the resume content matches the job description meaning."},
        "skill_match": {"score": skill_sc, "weight": WEIGHTS["skills"],
                         "note": f"{len(job.required_skills) - len(missing)}/{len(job.required_skills) or 0} required skills found."},
        "experience": {"score": exp_sc, "weight": WEIGHTS["experience"],
                        "note": f"Candidate has {candidate.experience_years} yrs vs {job.min_experience} yrs required."},
        "education": {"score": edu_sc, "weight": WEIGHTS["education"], "note": f"Detected: {candidate.education or 'none'}"},
        "certifications": {"score": cert_sc, "weight": WEIGHTS["certifications"], "note": f"{len(candidate.certifications)} certifications detected."},
    }

    return {
        "semantic_score": semantic,
        "skill_score": skill_sc,
        "experience_score": exp_sc,
        "education_score": edu_sc,
        "final_score": round(final, 4),
        "score_explanation": explanation,
        "missing_skills": missing,
    }


def detect_bias_flags(raw_text: str) -> list[str]:
    flags = []
    lowered = raw_text.lower()
    signals = {
        "age": ["date of birth", "dob:", "age:"],
        "marital_status": ["marital status", "married", "single (marital)"],
        "photo_reference": ["photograph attached", "photo attached"],
        "gender": ["gender:", "sex:"],
    }
    for category, keywords in signals.items():
        if any(kw in lowered for kw in keywords):
            flags.append(f"Resume contains {category.replace('_', ' ')} information — consider redacting before human review to reduce bias.")
    return flags
