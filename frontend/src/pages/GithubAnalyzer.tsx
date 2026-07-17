import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Github, Search, Star, GitFork, Users, BookOpen, ExternalLink, AlertCircle,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import Shell from "../components/Shell";
import { SkeletonCard } from "../components/Skeleton";
import { api, GithubAnalysisDTO } from "../api/client";

export default function GithubAnalyzer() {
  const [params] = useSearchParams();
  const [username, setUsername] = useState(params.get("username") || "");
  const [result, setResult] = useState<GithubAnalysisDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (refresh = false) => {
    const clean = username.trim().replace(/^@/, "");
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyzeGithub(clean, undefined, refresh);
      setResult(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Couldn't analyze this GitHub profile. Please try again.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const languageData = result
    ? Object.entries(result.data.languages)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([language, count]) => ({ language, repos: count }))
    : [];

  return (
    <Shell>
      <div className="p-8 max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center">
            <Github size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold">GitHub Profile Analyzer</h1>
            <p className="text-xs text-slate-400">Repositories, languages, commit activity, README quality &amp; an AI summary</p>
          </div>
        </div>

        <div className="flex gap-2 mt-6 mb-8">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
            placeholder="GitHub username (e.g. torvalds)"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
          />
          <button
            onClick={() => run()}
            disabled={loading || !username.trim()}
            className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            <Search size={16} /> {loading ? "Analyzing…" : "Analyze"}
          </button>
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {error && !loading && (
          <div className="flex items-start gap-2 text-sm bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl p-4">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        {result && !loading && (
          <div className="space-y-6">
            <div className="flex items-start gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
              <img
                src={result.data.profile.avatar_url}
                alt={result.username}
                className="w-16 h-16 rounded-full shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-bold">{result.data.profile.name || result.username}</h2>
                  <a
                    href={result.data.profile.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-slate-400 hover:text-brand-500"
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
                <p className="text-xs text-slate-400">@{result.data.profile.login} {result.data.profile.location && `· ${result.data.profile.location}`}</p>
                {result.data.profile.bio && <p className="text-sm mt-2">{result.data.profile.bio}</p>}
                <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><BookOpen size={13} /> {result.data.popularity.public_repo_count} repos</span>
                  <span className="flex items-center gap-1"><Users size={13} /> {result.data.popularity.followers} followers</span>
                  <span className="flex items-center gap-1"><Star size={13} /> {result.data.popularity.total_stars} stars</span>
                  <span className="flex items-center gap-1"><GitFork size={13} /> {result.data.popularity.total_forks} forks</span>
                </div>
              </div>
              <div className="text-center shrink-0">
                <p className="text-2xl font-extrabold text-brand-500">{result.data.readme_quality.average_score}</p>
                <p className="text-[10px] text-slate-400">avg README score</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
              <h3 className="text-sm font-semibold mb-2">AI Summary</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{result.ai_summary}</p>
            </div>

            {languageData.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
                <h3 className="text-sm font-semibold mb-3">Languages by repo count</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={languageData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="language" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="repos" fill="#2952f5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div>
              <h3 className="text-sm font-semibold text-slate-500 mb-3">Notable repositories</h3>
              <div className="space-y-3">
                {result.data.top_repos.map((repo) => (
                  <div key={repo.full_name} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-sm hover:text-brand-500 flex items-center gap-1"
                        >
                          {repo.name} <ExternalLink size={12} />
                        </a>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{repo.description || "No description provided."}</p>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 shrink-0">
                        <span className="flex items-center gap-1"><Star size={12} /> {repo.stars}</span>
                        <span className="flex items-center gap-1"><GitFork size={12} /> {repo.forks}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      {repo.language && (
                        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">{repo.language}</span>
                      )}
                      <span
                        className={`text-[10px] px-2 py-1 rounded-md ${
                          repo.readme_quality.score >= 70
                            ? "bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400"
                            : repo.readme_quality.score >= 40
                            ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                            : "bg-red-50 dark:bg-red-900/30 text-red-500"
                        }`}
                      >
                        README {repo.readme_quality.score}/100
                      </span>
                      {repo.commit_activity.status === "ok" && (
                        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                          {repo.commit_activity.total_last_12_weeks ?? 0} commits / 12wk
                        </span>
                      )}
                      {repo.commit_activity.status === "computing" && (
                        <span className="text-[10px] text-slate-400">commit stats still computing…</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
