"""
GitHub Profile Analyzer.

Talks to the public GitHub REST API (no scopes needed) to build a lightweight
technical profile: languages used, repo popularity, README quality, and
recent commit activity for the candidate's most notable repositories. An AI
summary is layered on top via `app.agents.agents.github_summary_agent`.

Works unauthenticated (60 requests/hour) or with a GITHUB_TOKEN configured
(5000 requests/hour) — see app/core/config.py.
"""
import base64
import re
import httpx
from app.core.config import get_settings

settings = get_settings()
GITHUB_API = "https://api.github.com"
TOP_REPOS_TO_INSPECT = 6


def _headers() -> dict:
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"
    return headers


class GithubUserNotFound(Exception):
    pass


class GithubRateLimited(Exception):
    pass


def _score_readme_quality(text: str) -> dict:
    if not text:
        return {"score": 0, "notes": ["No README found."]}
    length = len(text)
    headings = len(re.findall(r"^#{1,3}\s", text, re.MULTILINE))
    code_blocks = text.count("```")
    has_install = bool(re.search(r"install", text, re.IGNORECASE))
    has_usage = bool(re.search(r"usage|getting started|quick ?start", text, re.IGNORECASE))
    has_license = bool(re.search(r"license", text, re.IGNORECASE))
    has_badges = bool(re.search(r"!\[.*?\]\(https?://img\.shields\.io", text))

    score = 0
    score += 20 if length > 500 else (10 if length > 150 else 0)
    score += min(20, headings * 5)
    score += min(20, (code_blocks // 2) * 10)
    score += 15 if has_install else 0
    score += 15 if has_usage else 0
    score += 5 if has_license else 0
    score += 5 if has_badges else 0
    score = min(100, score)

    notes = []
    if length <= 150:
        notes.append("Very short README.")
    if not has_install:
        notes.append("No installation instructions found.")
    if not has_usage:
        notes.append("No usage/quick-start section found.")
    if code_blocks == 0:
        notes.append("No code examples.")
    if not notes:
        notes.append("Well-structured README with clear sections and examples.")

    return {"score": score, "notes": notes}


async def _fetch_readme(client: httpx.AsyncClient, full_name: str) -> str:
    try:
        resp = await client.get(f"{GITHUB_API}/repos/{full_name}/readme", headers=_headers())
        if resp.status_code != 200:
            return ""
        payload = resp.json()
        content = payload.get("content", "")
        if not content:
            return ""
        return base64.b64decode(content).decode("utf-8", errors="ignore")
    except Exception:
        return ""


async def _fetch_commit_activity(client: httpx.AsyncClient, full_name: str) -> dict:
    try:
        resp = await client.get(f"{GITHUB_API}/repos/{full_name}/stats/commit_activity", headers=_headers())
        if resp.status_code == 202:
            return {"status": "computing", "weekly_commits": []}
        if resp.status_code != 200:
            return {"status": "unavailable", "weekly_commits": []}
        weeks = resp.json() or []
        weekly_commits = [w.get("total", 0) for w in weeks[-12:]]  # last ~12 weeks
        return {"status": "ok", "weekly_commits": weekly_commits, "total_last_12_weeks": sum(weekly_commits)}
    except Exception:
        return {"status": "unavailable", "weekly_commits": []}


async def analyze_github_profile(username: str) -> dict:
    async with httpx.AsyncClient(timeout=20) as client:
        profile_resp = await client.get(f"{GITHUB_API}/users/{username}", headers=_headers())
        if profile_resp.status_code == 404:
            raise GithubUserNotFound(username)
        if profile_resp.status_code == 403:
            raise GithubRateLimited("GitHub API rate limit reached. Configure GITHUB_TOKEN for a higher limit.")
        profile_resp.raise_for_status()
        profile = profile_resp.json()

        repos_resp = await client.get(
            f"{GITHUB_API}/users/{username}/repos",
            params={"per_page": 100, "sort": "updated", "type": "owner"},
            headers=_headers(),
        )
        repos_resp.raise_for_status()
        all_repos = [r for r in repos_resp.json() if not r.get("fork")]

        language_counts: dict[str, int] = {}
        for repo in all_repos:
            lang = repo.get("language")
            if lang:
                language_counts[lang] = language_counts.get(lang, 0) + 1

        top_repos = sorted(all_repos, key=lambda r: r.get("stargazers_count", 0), reverse=True)[:TOP_REPOS_TO_INSPECT]

        repo_details = []
        readme_scores = []
        for repo in top_repos:
            full_name = repo["full_name"]
            readme_text = await _fetch_readme(client, full_name)
            readme_quality = _score_readme_quality(readme_text)
            commit_activity = await _fetch_commit_activity(client, full_name)
            readme_scores.append(readme_quality["score"])
            repo_details.append({
                "name": repo["name"],
                "full_name": full_name,
                "description": repo.get("description") or "",
                "language": repo.get("language"),
                "stars": repo.get("stargazers_count", 0),
                "forks": repo.get("forks_count", 0),
                "open_issues": repo.get("open_issues_count", 0),
                "updated_at": repo.get("updated_at"),
                "url": repo.get("html_url"),
                "readme_quality": readme_quality,
                "commit_activity": commit_activity,
            })

        avg_readme_score = round(sum(readme_scores) / len(readme_scores), 1) if readme_scores else 0

        return {
            "profile": {
                "login": profile.get("login"),
                "name": profile.get("name"),
                "bio": profile.get("bio"),
                "company": profile.get("company"),
                "location": profile.get("location"),
                "public_repos": profile.get("public_repos", 0),
                "followers": profile.get("followers", 0),
                "following": profile.get("following", 0),
                "created_at": profile.get("created_at"),
                "avatar_url": profile.get("avatar_url"),
                "html_url": profile.get("html_url"),
            },
            "languages": language_counts,
            "popularity": {
                "total_stars": sum(r.get("stargazers_count", 0) for r in all_repos),
                "total_forks": sum(r.get("forks_count", 0) for r in all_repos),
                "followers": profile.get("followers", 0),
                "public_repo_count": profile.get("public_repos", 0),
            },
            "readme_quality": {"average_score": avg_readme_score, "inspected_repos": len(readme_scores)},
            "top_repos": repo_details,
        }
