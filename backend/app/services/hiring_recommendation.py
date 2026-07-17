"""
AI Hiring Recommendation Engine.

Produces a deterministic, explainable "success probability" from the scoring
signals already on the candidate (final_score, missing skills, bias flags,
fraud risk) rather than a black-box model — this keeps the recommendation
auditable, which matters far more than an opaque percentage in a hiring
context. The LLM is used only to narrate the *reasoning* behind the numbers,
never to move the numbers themselves.
"""

DECISION_THRESHOLDS = [
    (80, "Strong Hire"),
    (60, "Hire"),
    (40, "Hold"),
    (0, "Reject"),
]


def _decision_for(probability: float) -> str:
    for threshold, label in DECISION_THRESHOLDS:
        if probability >= threshold:
            return label
    return "Reject"


def compute_recommendation_factors(candidate) -> dict:
    base = candidate.final_score or 0.0

    fraud_penalty = round((candidate.fraud_risk_score or 0) / 100 * 0.25, 4)

    bias_penalty = round(min(0.10, 0.02 * len(candidate.bias_flags or [])), 4)

    required_total = len(candidate.missing_skills or []) + len(candidate.extracted_skills or [])
    gap_ratio = (len(candidate.missing_skills or []) / required_total) if required_total else 0
    gap_penalty = round(min(0.20, gap_ratio * 0.25), 4)

    raw_probability = base - fraud_penalty - bias_penalty - gap_penalty
    probability = round(max(0.0, min(1.0, raw_probability)) * 100, 1)

    # Confidence reflects how much signal we actually have, not how good the score is.
    data_points = 0
    data_points += 1 if candidate.extracted_skills else 0
    data_points += 1 if candidate.experience_years else 0
    data_points += 1 if candidate.education else 0
    data_points += 1 if len(candidate.raw_text or "") > 400 else 0
    if data_points >= 4:
        confidence = "High"
    elif data_points >= 2:
        confidence = "Medium"
    else:
        confidence = "Low"

    return {
        "base_fit_score": round(base * 100, 1),
        "fraud_penalty": round(fraud_penalty * 100, 1),
        "bias_penalty": round(bias_penalty * 100, 1),
        "skill_gap_penalty": round(gap_penalty * 100, 1),
        "probability": probability,
        "decision": _decision_for(probability),
        "confidence": confidence,
    }
