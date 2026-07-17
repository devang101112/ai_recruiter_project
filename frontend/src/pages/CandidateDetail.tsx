import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Mail, ListChecks, TrendingDown, AlertTriangle, ShieldAlert, Gauge, Github, Link2,
} from "lucide-react";
import Shell from "../components/Shell";
import { api } from "../api/client";

export default function CandidateDetail() {
  const { candidateId } = useParams<{ candidateId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"overview" | "questions" | "email" | "gap" | "fraud" | "recommendation" | "github">("overview");

  const { data: candidate } = useQuery({
    queryKey: ["candidate", candidateId],
    queryFn: async () => (await api.getCandidate(candidateId!)).data,
    enabled: !!candidateId,
  });

  const questions = useMutation({
    mutationFn: () => api.interviewQuestions(candidateId!),
  });

  const [tone, setTone] = useState("professional");
  const [purpose, setPurpose] = useState("interview_invite");
  const emailGen = useMutation({
    mutationFn: () => api.generateEmail(candidateId!, tone, purpose),
  });

  const gap = useMutation({
    mutationFn: () => api.skillGap(candidateId!),
  });

  const fraud = useMutation({
    mutationFn: () => api.fraudCheck(candidateId!),
  });

  const recommendation = useMutation({
    mutationFn: () => api.recommendation(candidateId!),
  });

  const [githubUsername, setGithubUsername] = useState("");
  const githubAnalysis = useMutation({
    mutationFn: () => api.analyzeGithub(githubUsername || candidate?.github_username || "", candidateId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["candidate", candidateId] }),
  });

  if (!candidate) {
    return (
      <Shell>
        <div className="p-8 text-sm text-slate-400">Loading candidate…</div>
      </Shell>
    );
  }

  const pct = Math.round(candidate.final_score * 100);

  return (
    <Shell>
      <div className="p-8 max-w-4xl mx-auto">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand-500 mb-4">
          <ArrowLeft size={14} /> Back
        </button>

        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 rounded-full bg-brand-100 dark:bg-brand-900 flex items-center justify-center text-brand-700 dark:text-brand-200 font-bold text-xl">
            {candidate.full_name?.[0]?.toUpperCase() || "?"}
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold">{candidate.full_name}</h1>
            <p className="text-xs text-slate-400">{candidate.email || "no email detected"} · {candidate.filename}</p>
          </div>
          <div className={`text-2xl font-extrabold ${pct >= 75 ? "text-green-500" : pct >= 50 ? "text-amber-500" : "text-red-400"}`}>
            {pct}%
          </div>
        </div>

        {candidate.bias_flags.length > 0 && (
          <div className="flex items-start gap-2 text-xs bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded-xl p-3 mb-6">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <ul className="space-y-1">
              {candidate.bias_flags.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-2 mb-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {[
            { key: "overview", label: "Score Breakdown" },
            { key: "recommendation", label: "Recommendation" },
            { key: "fraud", label: "Fraud Risk" },
            { key: "questions", label: "Interview Questions" },
            { key: "email", label: "Email Generator" },
            { key: "gap", label: "Skill Gap" },
            { key: "github", label: "GitHub" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
              className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px transition whitespace-nowrap ${
                tab === t.key ? "border-brand-500 text-brand-500" : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <div className="space-y-3">
            {Object.entries(candidate.score_explanation).map(([key, val]) => (
              <div key={key} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-sm font-semibold capitalize">{key.replace(/_/g, " ")}</p>
                  <p className="text-sm font-bold">{Math.round(val.score * 100)}%</p>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-brand-500" style={{ width: `${val.score * 100}%` }} />
                </div>
                <p className="text-xs text-slate-400 mt-2">{val.note}</p>
              </div>
            ))}
          </div>
        )}

        {tab === "questions" && (
          <div>
            <button
              onClick={() => questions.mutate()}
              disabled={questions.isPending}
              className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold mb-4 disabled:opacity-60"
            >
              <ListChecks size={16} /> {questions.isPending ? "Generating…" : "Generate Interview Questions"}
            </button>
            {questions.data && (
              <ol className="space-y-2 list-decimal list-inside text-sm">
                {questions.data.data.questions.map((q, i) => (
                  <li key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                    {q}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {tab === "email" && (
          <div className="space-y-4">
            <div className="flex gap-3">
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              >
                <option value="interview_invite">Interview invite</option>
                <option value="rejection">Rejection</option>
                <option value="offer">Offer</option>
                <option value="follow_up">Follow up</option>
              </select>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              >
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="formal">Formal</option>
              </select>
              <button
                onClick={() => emailGen.mutate()}
                disabled={emailGen.isPending}
                className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                <Mail size={16} /> {emailGen.isPending ? "Writing…" : "Generate"}
              </button>
            </div>
            {emailGen.data && (
              <pre className="whitespace-pre-wrap text-sm rounded-xl border border-slate-200 dark:border-slate-800 p-4 font-sans">
                {emailGen.data.data.email}
              </pre>
            )}
          </div>
        )}

        {tab === "gap" && (
          <div>
            <button
              onClick={() => gap.mutate()}
              disabled={gap.isPending}
              className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold mb-4 disabled:opacity-60"
            >
              <TrendingDown size={16} /> {gap.isPending ? "Analyzing…" : "Analyze Skill Gaps"}
            </button>
            {gap.data && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {(gap.data.data as any).missing_skills.map((s: string) => (
                    <span key={s} className="text-xs bg-red-50 dark:bg-red-900/20 text-red-500 px-2 py-1 rounded-md">
                      {s}
                    </span>
                  ))}
                </div>
                <p className="text-sm rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  {(gap.data.data as any).narrative}
                </p>
              </div>
            )}
          </div>
        )}
        {tab === "fraud" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert size={16} className="text-red-400" />
                <span className="text-sm font-semibold">Rule-based risk score: {candidate.fraud_risk_score}/100</span>
              </div>
              <button
                onClick={() => fraud.mutate()}
                disabled={fraud.isPending}
                className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {fraud.isPending ? "Analyzing…" : "Run Fraud Check"}
              </button>
            </div>

            {candidate.fraud_flags.length > 0 && (
              <ul className="space-y-1.5 mb-4">
                {candidate.fraud_flags.map((f, i) => (
                  <li key={i} className="text-sm bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 rounded-xl p-3">
                    {f}
                  </li>
                ))}
              </ul>
            )}
            {candidate.fraud_flags.length === 0 && !fraud.data && (
              <p className="text-sm text-slate-400 mb-4">No automated risk signals detected on upload.</p>
            )}

            {fraud.isError && (
              <p className="text-xs text-red-500 mb-4">Couldn't reach the AI service for a narrative. The rule-based flags above are still accurate.</p>
            )}

            {fraud.data && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-sm font-semibold mb-2">AI narrative</p>
                <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{fraud.data.data.narrative}</p>
              </div>
            )}
          </div>
        )}

        {tab === "recommendation" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Gauge size={18} className="text-brand-500" />
                {candidate.hiring_recommendation?.decision ? (
                  <div>
                    <span className="text-lg font-extrabold">{candidate.hiring_recommendation.probability}%</span>
                    <span className="text-sm text-slate-400 ml-2">success probability</span>
                  </div>
                ) : (
                  <span className="text-sm text-slate-400">Not yet computed</span>
                )}
              </div>
              <button
                onClick={() => recommendation.mutate()}
                disabled={recommendation.isPending}
                className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {recommendation.isPending ? "Computing…" : "Get AI Recommendation"}
              </button>
            </div>

            {candidate.hiring_recommendation?.decision && !recommendation.data && (
              <span
                className={`inline-block text-xs px-3 py-1.5 rounded-full font-semibold mb-4 ${
                  candidate.hiring_recommendation.decision === "Strong Hire"
                    ? "bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400"
                    : candidate.hiring_recommendation.decision === "Hire"
                    ? "bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-300"
                    : candidate.hiring_recommendation.decision === "Hold"
                    ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                    : "bg-red-50 dark:bg-red-900/30 text-red-500"
                }`}
              >
                {candidate.hiring_recommendation.decision} · {candidate.hiring_recommendation.confidence} confidence
              </span>
            )}

            {recommendation.data && (
              <div className="space-y-4">
                <span
                  className={`inline-block text-xs px-3 py-1.5 rounded-full font-semibold ${
                    recommendation.data.data.decision === "Strong Hire"
                      ? "bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400"
                      : recommendation.data.data.decision === "Hire"
                      ? "bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-300"
                      : recommendation.data.data.decision === "Hold"
                      ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                      : "bg-red-50 dark:bg-red-900/30 text-red-500"
                  }`}
                >
                  {recommendation.data.data.decision} · {recommendation.data.data.confidence} confidence
                </span>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-slate-400">Base fit score</span><span>{recommendation.data.data.factors.base_fit_score}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Fraud-risk penalty</span><span>-{recommendation.data.data.factors.fraud_penalty}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Bias-flag penalty</span><span>-{recommendation.data.data.factors.bias_penalty}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Skill-gap penalty</span><span>-{recommendation.data.data.factors.skill_gap_penalty}</span></div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-sm font-semibold mb-2">AI reasoning</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{recommendation.data.data.reasoning}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "github" && (
          <div>
            <div className="flex gap-2 mb-4">
              <div className="flex-1 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2">
                <Link2 size={14} className="text-slate-400 shrink-0" />
                <input
                  value={githubUsername}
                  onChange={(e) => setGithubUsername(e.target.value)}
                  placeholder={candidate.github_username || "GitHub username"}
                  className="flex-1 bg-transparent text-sm outline-none"
                />
              </div>
              <button
                onClick={() => githubAnalysis.mutate()}
                disabled={githubAnalysis.isPending || (!githubUsername && !candidate.github_username)}
                className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                <Github size={16} /> {githubAnalysis.isPending ? "Analyzing…" : "Analyze"}
              </button>
            </div>

            {githubAnalysis.isError && (
              <p className="text-xs text-red-500 mb-4">
                {(githubAnalysis.error as any)?.response?.data?.detail || "Couldn't analyze this GitHub profile."}
              </p>
            )}

            {!githubAnalysis.data && !githubAnalysis.isPending && (
              <p className="text-sm text-slate-400">
                Attach this candidate's GitHub username to pull languages, repo popularity, README quality, and an
                AI summary of their public engineering footprint.
              </p>
            )}

            {githubAnalysis.data && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-4 text-sm">
                  <span>{githubAnalysis.data.data.data.popularity.public_repo_count} repos</span>
                  <span>{githubAnalysis.data.data.data.popularity.followers} followers</span>
                  <span>{githubAnalysis.data.data.data.popularity.total_stars} stars</span>
                  <span>README quality {githubAnalysis.data.data.data.readme_quality.average_score}/100</span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-sm font-semibold mb-2">AI summary</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{githubAnalysis.data.data.ai_summary}</p>
                </div>
                <a
                  href={`/github-analyzer?username=${githubAnalysis.data.data.username}`}
                  className="text-xs text-brand-500 hover:underline"
                >
                  View full repository breakdown in GitHub Analyzer →
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </Shell>
  );
}
