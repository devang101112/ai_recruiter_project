import re
import fitz  # PyMuPDF

SKILL_BANK = [
    "python", "java", "javascript", "typescript", "react", "node.js", "fastapi",
    "django", "flask", "sql", "postgresql", "mysql", "mongodb", "redis", "docker",
    "kubernetes", "aws", "azure", "gcp", "machine learning", "deep learning",
    "nlp", "pytorch", "tensorflow", "langchain", "langgraph", "rag", "git",
    "ci/cd", "microservices", "graphql", "rest api", "spring boot", "c++", "c#",
    "go", "rust", "html", "css", "tailwind", "vue", "angular", "pandas", "numpy",
    "spark", "hadoop", "airflow", "kafka", "terraform", "linux", "agile", "scrum",
]

EDU_PATTERNS = [
    r"b\.?tech", r"m\.?tech", r"bachelor[s]?", r"master[s]?", r"phd", r"b\.?e\.?",
    r"m\.?s\.?", r"mba", r"b\.?sc", r"m\.?sc",
]

CERT_KEYWORDS = ["certified", "certification", "certificate"]


def extract_text_from_pdf(file_path: str) -> str:
    chunks = []
    with fitz.open(file_path) as doc:
        page_idx = 0
        while page_idx < len(doc):
            chunks.append(doc[page_idx].get_text())
            page_idx += 1
    return "\n".join(chunks)


def guess_name(text: str, fallback: str) -> str:
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    idx = 0
    while idx < min(5, len(lines)):
        candidate = lines[idx]
        word_count = len(candidate.split())
        if 1 < word_count <= 4 and not any(ch.isdigit() for ch in candidate) and "@" not in candidate:
            return candidate.title()
        idx += 1
    return fallback


def extract_email(text: str) -> str:
    match = re.search(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", text)
    return match.group(0) if match else ""


def extract_skills(text: str) -> list[str]:
    lowered = text.lower()
    found = []
    for skill in SKILL_BANK:
        if skill in lowered:
            found.append(skill)
    return sorted(set(found))


def extract_experience_years(text: str) -> float:
    matches = re.findall(r"(\d+(?:\.\d+)?)\s*\+?\s*year[s]?", text.lower())
    years = [float(m) for m in matches if float(m) < 40]
    return max(years) if years else 0.0


def extract_education(text: str) -> list[str]:
    lowered = text.lower()
    hits = []
    for pattern in EDU_PATTERNS:
        if re.search(pattern, lowered):
            hits.append(pattern.replace(r"\.?", "").replace(r"[s]?", "").upper())
    return sorted(set(hits))


def extract_certifications(text: str) -> list[str]:
    lines = text.splitlines()
    results = []
    for line in lines:
        low = line.lower()
        if any(kw in low for kw in CERT_KEYWORDS) and len(line.strip()) < 120:
            results.append(line.strip())
    return results[:10]


def parse_resume(file_path: str, fallback_name: str) -> dict:
    text = extract_text_from_pdf(file_path)
    return {
        "raw_text": text,
        "full_name": guess_name(text, fallback_name),
        "email": extract_email(text),
        "extracted_skills": extract_skills(text),
        "experience_years": extract_experience_years(text),
        "education": extract_education(text),
        "certifications": extract_certifications(text),
    }
