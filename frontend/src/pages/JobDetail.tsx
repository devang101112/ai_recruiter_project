import { useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Upload, ArrowLeft, MessageSquare, Send, AlertTriangle, GitCompare, ShieldAlert } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import Shell from "../components/Shell";
import { SkeletonRow } from "../components/Skeleton";
import { api, CandidateDTO } from "../api/client";

export default function JobDetail() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatLog, setChatLog] = useState<{ role: "user" | "ai"; text: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev; // cap comparison at 4 candidates
      return [...prev, id];
    });
  };

  const { data: job } = useQuery({
    queryKey: ["job", jobId],
    queryFn: async () => (await api.getJob(jobId!)).data,
    enabled: !!jobId,
  });

  const { data: candidates, isLoading } = useQuery({
    queryKey: ["candidates", jobId],
    queryFn: async () => (await api.listCandidates(jobId!)).data,
    enabled: !!jobId,
  });

  const upload = useMutation({
    mutationFn: (files: File[]) => api.uploadResumes(jobId!, files),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["candidates", jobId] }),
  });

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    upload.mutate(Array.from(files));
  };

  const sendChat = async () => {
    if (!chatInput.trim()) return;
    const msg = chatInput;
    setChatLog((l) => [...l, { role: "user", text: msg }]);
    setChatInput("");
    setChatLoading(true);
    try {
      const res = await api.chat(jobId!, msg);
      setChatLog((l) => [...l, { role: "ai", text: res.data.reply }]);
    } catch {
      setChatLog((l) => [...l, { role: "ai", text: "Something went wrong reaching the AI service." }]);
    } finally {
      setChatLoading(false);
    }
  };

  const chartData = (candidates || []).slice(0, 8).map((c) => ({
    name: c.full_name.split(" ")[0],
    score: Math.round(c.final_score * 100),
  }));

  return (
    <Shell>
      <div className="p-8 max-w-6xl mx-auto">
        <button onClick={() => navigate("/dashboard")} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand-500 mb-4">
          <ArrowLeft size={14} /> Back to dashboard
        </button>

        {job && (
          <div className="flex items-start justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold">{job.title}</h1>
              <p className="text-sm text-slate-400 mt-1 max-w-2xl line-clamp-2">{job.description}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {job.required_skills.map((s) => (
                  <span key={s} className="text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={() => setChatOpen(true)}
              className="flex items-center gap-2 border border-brand-500 text-brand-500 hover:bg-brand-500 hover:text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              <MessageSquare size={16} /> Ask AI Recruiter
            </button>
          </div>
        )}

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInput.current?.click()}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center cursor-pointer hover:border-brand-500 transition mb-8"
        >
          <Upload className="mx-auto mb-2 text-brand-500" size={26} />
          <p className="text-sm font-medium">Drop resumes here or click to upload</p>
          <p className="text-xs text-slate-400 mt-1">PDF only · multiple files supported</p>
          {upload.isPending && <p className="text-xs text-brand-500 mt-2">Parsing, embedding and scoring resumes…</p>}
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {chartData.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 mb-8 bg-white dark:bg-slate-900/40">
            <h3 className="text-sm font-semibold mb-3">Top candidate scores</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#2952f5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-500">Ranked Candidates</h2>
          {selectedIds.length > 0 && (
            <button
              onClick={() => navigate(`/compare?ids=${selectedIds.join(",")}`)}
              disabled={selectedIds.length < 2}
              className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
            >
              <GitCompare size={14} /> Compare {selectedIds.length} selected
            </button>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/40">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} />)}
          {!isLoading && candidates?.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-12">No candidates yet — upload resumes above.</p>
          )}
          {candidates?.map((c, i) => (
            <CandidateRow
              key={c.id}
              candidate={c}
              rank={i + 1}
              onClick={() => navigate(`/candidates/${c.id}`)}
              selected={selectedIds.includes(c.id)}
              onToggleSelect={() => toggleSelected(c.id)}
            />
          ))}
        </div>
      </div>

      {chatOpen && (
        <div className="fixed bottom-6 right-6 w-96 max-w-[90vw] bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col h-[480px] z-50">
          <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
            <p className="font-semibold text-sm">AI Recruiter Chat</p>
            <button onClick={() => setChatOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-sm">
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatLog.length === 0 && (
              <p className="text-xs text-slate-400">
                Ask things like "who are the top 3 candidates for cloud experience?" or "does anyone have Kubernetes but not
                AWS?"
              </p>
            )}
            {chatLog.map((m, i) => (
              <div
                key={i}
                className={`text-sm rounded-xl px-3 py-2 max-w-[85%] whitespace-pre-wrap ${
                  m.role === "user" ? "bg-brand-500 text-white ml-auto" : "bg-slate-100 dark:bg-slate-800"
                }`}
              >
                {m.text}
              </div>
            ))}
            {chatLoading && <div className="text-xs text-slate-400">AI Recruiter is thinking…</div>}
          </div>
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendChat()}
              placeholder="Ask about your candidates..."
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button onClick={sendChat} className="bg-brand-500 hover:bg-brand-600 text-white rounded-xl px-3">
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </Shell>
  );
}

function CandidateRow({
  candidate,
  rank,
  onClick,
  selected,
  onToggleSelect,
}: {
  candidate: CandidateDTO;
  rank: number;
  onClick: () => void;
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const pct = Math.round(candidate.final_score * 100);
  const decision = candidate.hiring_recommendation?.decision;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex items-center gap-4 p-4 border-b border-slate-100 dark:border-slate-800 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/40"
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={(e) => {
          e.stopPropagation();
          onToggleSelect();
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-4 h-4 accent-brand-500 shrink-0"
        title="Select for comparison"
      />
      <div onClick={onClick} className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer">
        <div className="w-8 text-center font-bold text-slate-300 dark:text-slate-600">#{rank}</div>
        <div className="w-10 h-10 rounded-full bg-brand-100 dark:bg-brand-900 flex items-center justify-center text-brand-700 dark:text-brand-200 font-bold text-sm">
          {candidate.full_name?.[0]?.toUpperCase() || "?"}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate flex items-center gap-2">
            {candidate.full_name}
            {candidate.bias_flags.length > 0 && <AlertTriangle size={13} className="text-amber-500" />}
            {candidate.fraud_risk_score >= 50 && (
              <span title="Elevated fraud risk">
                <ShieldAlert size={13} className="text-red-400" />
              </span>
            )}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {candidate.experience_years}y exp · {candidate.extracted_skills.slice(0, 5).join(", ") || "no skills detected"}
          </p>
        </div>
        {decision && (
          <span
            className={`hidden md:block text-[10px] px-2 py-1 rounded-full font-medium ${
              decision === "Strong Hire"
                ? "bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400"
                : decision === "Hire"
                ? "bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-300"
                : decision === "Hold"
                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                : "bg-red-50 dark:bg-red-900/30 text-red-500"
            }`}
          >
            {decision}
          </span>
        )}
        {candidate.missing_skills.length > 0 && (
          <span className="hidden sm:block text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 px-2 py-1 rounded-full">
            {candidate.missing_skills.length} gaps
          </span>
        )}
        <div className="w-16 text-right">
          <span
            className={`text-sm font-bold ${pct >= 75 ? "text-green-500" : pct >= 50 ? "text-amber-500" : "text-red-400"}`}
          >
            {pct}%
          </span>
        </div>
      </div>
    </motion.div>
  );
}
