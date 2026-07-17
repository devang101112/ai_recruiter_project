import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Send, Sparkles, User as UserIcon } from "lucide-react";
import Shell from "../components/Shell";
import { api, CopilotTurn } from "../api/client";

interface DisplayMessage extends CopilotTurn {
  candidates?: { id: string; full_name: string; job_title: string; final_score: number }[];
}

const SUGGESTIONS = [
  "Who are the top 3 candidates across all my open jobs?",
  "Does anyone have Kubernetes experience but is missing AWS?",
  "Which candidates have the highest fraud risk right now?",
  "Who's the strongest candidate for a senior backend role?",
];

export default function Copilot() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const send = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    setError(null);
    const nextMessages: DisplayMessage[] = [...messages, { role: "user", text }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    try {
      const history: CopilotTurn[] = nextMessages.map((m) => ({ role: m.role, text: m.text }));
      const res = await api.copilotChat(text, history.slice(0, -1));
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: res.data.reply, candidates: res.data.candidates_considered },
      ]);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "The Hiring Copilot couldn't reach the AI service. Please try again.");
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: "Sorry, something went wrong reaching the AI service. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell>
      <div className="p-8 max-w-4xl mx-auto flex flex-col h-[calc(100vh-2rem)]">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center">
            <Bot size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold">AI Hiring Copilot</h1>
            <p className="text-xs text-slate-400">Ask about candidates across all of your open job postings</p>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto mt-6 mb-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 space-y-4"
        >
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center gap-4 text-slate-400">
              <Sparkles size={28} className="text-brand-400" />
              <p className="text-sm max-w-sm">
                I can search across every candidate in every job you've posted, recommend who to move forward
                with, and explain why — with follow-up questions welcome.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="text-xs text-left rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 hover:border-brand-500 hover:text-brand-500 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${
                  m.role === "user" ? "bg-brand-500 text-white" : "bg-slate-100 dark:bg-slate-800 text-brand-500"
                }`}
              >
                {m.role === "user" ? <UserIcon size={15} /> : <Bot size={15} />}
              </div>
              <div className={`max-w-[80%] ${m.role === "user" ? "text-right" : ""}`}>
                <div
                  className={`inline-block text-sm rounded-2xl px-4 py-2.5 whitespace-pre-wrap text-left ${
                    m.role === "user" ? "bg-brand-500 text-white" : "bg-slate-100 dark:bg-slate-800"
                  }`}
                >
                  {m.text}
                </div>
                {m.candidates && m.candidates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2 justify-start">
                    {m.candidates.slice(0, 6).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => navigate(`/candidates/${c.id}`)}
                        className="text-[11px] bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 px-2 py-1 rounded-full hover:bg-brand-100 dark:hover:bg-brand-900 transition"
                      >
                        {c.full_name} · {c.job_title} · {Math.round(c.final_score * 100)}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 text-brand-500 flex items-center justify-center">
                <Bot size={15} />
              </div>
              <div className="text-sm text-slate-400 rounded-2xl px-4 py-2.5 bg-slate-100 dark:bg-slate-800 animate-pulse">
                Searching your candidate database…
              </div>
            </div>
          )}
        </div>

        {error && <p className="text-xs text-red-500 mb-2">{error}</p>}

        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Ask the Hiring Copilot about your candidates..."
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
          />
          <button
            onClick={() => send()}
            disabled={loading || !input.trim()}
            className="bg-brand-500 hover:bg-brand-600 text-white rounded-xl px-4 disabled:opacity-50"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </Shell>
  );
}
