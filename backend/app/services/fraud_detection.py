"""
Resume fraud / integrity heuristics.

These are deliberately transparent, rule-based signals (no LLM call, runs at
upload time just like bias-flag detection) so every risk score is fully
explainable and reproducible. A narrative summary can be layered on top via
`app.agents.agents.fraud_narrative_agent` when the recruiter opens the tab.

None of these signals prove fraud on their own — they surface resumes that
deserve a closer human look, which is why the output is framed as a "risk
score" with explanations rather than a verdict.
"""
import re
from difflib import SequenceMatcher
from collections import Counter

BUZZWORDS = [
    "synergy", "synergize", "go-getter", "goget­ter", "team player", "results-driven",
    "results driven", "detail-oriented", "detail oriented", "hardworking", "hard-working",
    "passionate", "dynamic", "self-starter", "self starter", "rockstar", "rock star",
    "ninja", "guru", "wizard", "proactive", "excellent communication skills",
    "fast learner", "strategic thinker", "outside the box", "value-add", "value add",
    "world-class", "world class", "cutting-edge", "cutting edge", "best-in-class",
    "best in class", "hit the ground running", "thought leader", "visionary",
]

MONTHS = (
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
    "aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
)
DATE_RANGE_RE = re.compile(
    rf"(?:(?:{MONTHS})[.,]?\s+)?(\d{{4}})\s*(?:-|–|—|to)\s*"
    rf"(?:(?:{MONTHS})[.,]?\s+)?(\d{{4}}|present|current|now)",
    re.IGNORECASE,
)

SKILL_STUFFING_THRESHOLD = 22
SKILL_DENSITY_THRESHOLD = 0.045  # skills mentioned / total words


def detect_skill_stuffing(skills: list[str], raw_text: str) -> dict:
    word_count = max(len(raw_text.split()), 1)
    skill_count = len(skills)
    density = round(skill_count / word_count, 4)
    flagged = skill_count >= SKILL_STUFFING_THRESHOLD or density >= SKILL_DENSITY_THRESHOLD
    return {
        "flagged": flagged,
        "skill_count": skill_count,
        "word_count": word_count,
        "density": density,
        "note": (
            f"{skill_count} distinct skills detected across {word_count} words of resume text "
            f"(density {density:.1%}). "
            + ("This is unusually high and can indicate keyword stuffing rather than genuine depth."
               if flagged else "This is within a normal range.")
        ),
    }


def _parse_year(token: str, this_year: int) -> int:
    token = token.strip().lower()
    if token in ("present", "current", "now"):
        return this_year
    return int(token)


def detect_timeline_inconsistencies(raw_text: str, this_year: int = 2026) -> dict:
    matches = DATE_RANGE_RE.findall(raw_text)
    ranges = []
    for start_raw, end_raw in matches:
        try:
            start = _parse_year(start_raw, this_year)
            end = _parse_year(end_raw, this_year)
        except ValueError:
            continue
        if end < start:
            continue
        if end - start > 30:
            continue
        ranges.append((start, end))

    ranges = sorted(set(ranges))
    overlaps = []
    for i in range(len(ranges)):
        for j in range(i + 1, len(ranges)):
            a, b = ranges[i], ranges[j]
            # overlap of more than a single year, between two *distinct* full-time-looking spans
            overlap_start = max(a[0], b[0])
            overlap_end = min(a[1], b[1])
            if overlap_end - overlap_start >= 2 and a != b:
                overlaps.append({"range_a": list(a), "range_b": list(b)})

    future_dates = [r for r in ranges if r[1] > this_year]
    flagged = len(overlaps) > 0 or len(future_dates) > 0
    notes = []
    if overlaps:
        notes.append(f"{len(overlaps)} pair(s) of date ranges overlap by 2+ years, which is unusual for sequential roles or degrees.")
    if future_dates:
        notes.append(f"{len(future_dates)} date range(s) extend beyond the current year ({this_year}).")
    if not notes:
        notes.append("No overlapping or out-of-range date spans detected.")

    return {
        "flagged": flagged,
        "detected_ranges": [list(r) for r in ranges],
        "overlaps": overlaps,
        "note": " ".join(notes),
    }


def detect_duplicate_projects(raw_text: str, similarity_threshold: float = 0.85) -> dict:
    # Split into candidate "blocks" — paragraphs of reasonable length, likely project/role descriptions.
    blocks = [b.strip() for b in re.split(r"\n\s*\n", raw_text) if len(b.strip()) > 60]
    duplicates = []
    for i in range(len(blocks)):
        for j in range(i + 1, len(blocks)):
            ratio = SequenceMatcher(None, blocks[i][:600], blocks[j][:600]).ratio()
            if ratio >= similarity_threshold:
                duplicates.append({
                    "similarity": round(ratio, 3),
                    "excerpt_a": blocks[i][:120],
                    "excerpt_b": blocks[j][:120],
                })
    flagged = len(duplicates) > 0
    return {
        "flagged": flagged,
        "duplicate_pairs": duplicates[:5],
        "note": (
            f"{len(duplicates)} near-duplicate content block(s) found — possible copy-pasted project "
            "descriptions reused across roles."
            if flagged else "No near-duplicate content blocks detected."
        ),
    }


def detect_buzzword_overuse(raw_text: str) -> dict:
    lowered = raw_text.lower()
    word_count = max(len(raw_text.split()), 1)
    hits = Counter()
    for phrase in BUZZWORDS:
        count = lowered.count(phrase)
        if count:
            hits[phrase] = count
    total_hits = sum(hits.values())
    density = round(total_hits / word_count, 4)
    flagged = total_hits >= 6 or density >= 0.02
    top = [f"{phrase} (×{count})" for phrase, count in hits.most_common(6)]
    return {
        "flagged": flagged,
        "total_hits": total_hits,
        "density": density,
        "top_phrases": top,
        "note": (
            f"{total_hits} buzzword/cliché occurrences detected ({density:.1%} of words). "
            + ("Heavy reliance on generic phrases with little concrete detail can mask a lack of substance."
               if flagged else "Buzzword usage is within a normal range.")
        ),
    }


def compute_fraud_report(skills: list[str], raw_text: str) -> dict:
    raw_text = raw_text or ""
    skill_stuffing = detect_skill_stuffing(skills, raw_text)
    timeline = detect_timeline_inconsistencies(raw_text)
    duplicates = detect_duplicate_projects(raw_text)
    buzzwords = detect_buzzword_overuse(raw_text)

    # Weighted risk score out of 100 — each signal contributes independently.
    score = 0.0
    score += 30 if skill_stuffing["flagged"] else 0
    score += 30 if timeline["flagged"] else 0
    score += 25 if duplicates["flagged"] else 0
    score += 15 if buzzwords["flagged"] else 0
    score = round(min(100.0, score), 1)

    flags = []
    if skill_stuffing["flagged"]:
        flags.append(f"Possible skill stuffing: {skill_stuffing['note']}")
    if timeline["flagged"]:
        flags.append(f"Timeline inconsistency: {timeline['note']}")
    if duplicates["flagged"]:
        flags.append(f"Duplicate content: {duplicates['note']}")
    if buzzwords["flagged"]:
        flags.append(f"Buzzword overuse: {buzzwords['note']}")

    return {
        "risk_score": score,
        "flags": flags,
        "report": {
            "skill_stuffing": skill_stuffing,
            "timeline": timeline,
            "duplicate_projects": duplicates,
            "buzzwords": buzzwords,
        },
    }
