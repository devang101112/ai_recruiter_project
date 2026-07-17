import { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Legend, Tooltip,
} from "recharts";
import { ArrowLeft, Download, ThumbsUp, ThumbsDown, AlertCircle } from "lucide-react";
import Shell from "../components/Shell";
import { api, CompareCandidatesDTO } from "../api/client";

const COLORS = ["#2952f5", "#f59e0b", "#10b981", "#ef4444"];

export default function Compare() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ids = (params.get("ids") || "").split(",").filter(Boolean);
  const [data, setData] = useState<CompareCandidatesDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ids.length < 2) {
      setError("Select between 2 and 4 candidates on the job page to compare them.");
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .compareCandidates(ids)
      .then((res) => setData(res.data))
      .catch((err) => setError(err?.response?.data?.detail || "Couldn't load the comparison."))
      .finally(() => setLoading(false));
  }, [ids.join(",")]);

  const exportPdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      const canvas = await html2canvas(reportRef.current, { scale: 2, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "PNG", 0, position, pageWidth, imgHeight);
      heightLeft -= pdf.internal.pageSize.getHeight();

      while (heightLeft > 0) {
        position -= pdf.internal.pageSize.getHeight();
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, pageWidth, imgHeight);
        heightLeft -= pdf.internal.pageSize.getHeight();
      }

      pdf.save("candidate-comparison.pdf");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Shell>
      <div className="p-8 max-w-5xl mx-auto">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand-500 mb-4">
          <ArrowLeft size={14} /> Back
        </button>

        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Candidate Comparison</h1>
            <p className="text-sm text-slate-400">Side-by-side scoring, skill overlap, and AI strengths/weaknesses</p>
          </div>
          {data && (
            <button
              onClick={exportPdf}
              disabled={exporting}
              className="flex items-center gap-2 border border-brand-500 text-brand-500 hover:bg-brand-500 hover:text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition disabled:opacity-60"
            >
              <Download size={16} /> {exporting ? "Exporting…" : "Export PDF"}
            </button>
          )}
        </div>

        {loading && <p className="text-sm text-slate-400">Comparing candidates…</p>}

        {error && !loading && (
          <div className="flex items-start gap-2 text-sm bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl p-4">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        {data && !loading && (
          <div ref={reportRef} className="space-y-6 bg-surface-light dark:bg-surface-dark p-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {data.candidates.map((c, i) => (
                <div
                  key={c.id}
                  onClick={() => navigate(`/candidates/${c.id}`)}
                  className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900/40"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                    <p className="text-sm font-semibold truncate">{c.full_name}</p>
                  </div>
                  <p className="text-2xl font-extrabold">{Math.round(c.final_score * 100)}%</p>
                  {c.hiring_recommendation?.decision && (
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                      {c.hiring_recommendation.decision}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
              <h3 className="text-sm font-semibold mb-3">Score breakdown (radar)</h3>
              <ResponsiveContainer width="100%" height={340}>
                <RadarChart data={buildRadarSeries(data)} outerRadius="75%">
                  <PolarGrid />
                  <PolarAngleAxis dataKey="metric" fontSize={11} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} fontSize={10} />
                  {data.candidates.map((c, i) => (
                    <Radar
                      key={c.id}
                      name={c.full_name}
                      dataKey={c.full_name}
                      stroke={COLORS[i % COLORS.length]}
                      fill={COLORS[i % COLORS.length]}
                      fillOpacity={0.15}
                    />
                  ))}
                  <Legend />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
              <h3 className="text-sm font-semibold mb-3">Skill overlap</h3>
              {Object.keys(data.skill_overlap).length === 0 ? (
                <p className="text-sm text-slate-400">No skills shared by 2 or more of the selected candidates.</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(data.skill_overlap).map(([skill, names]) => (
                    <div key={skill} className="flex items-center justify-between text-sm border-b border-slate-100 dark:border-slate-800 pb-2">
                      <span className="font-medium">{skill}</span>
                      <span className="text-xs text-slate-400">{names.join(", ")}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.candidates.map((c) => {
                const narrative = data.narratives[c.id];
                return (
                  <div key={c.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
                    <p className="text-sm font-semibold mb-3">{c.full_name}</p>
                    {narrative ? (
                      <div className="space-y-3">
                        <div className="flex gap-2 text-sm">
                          <ThumbsUp size={15} className="text-green-500 shrink-0 mt-0.5" />
                          <p>{narrative.strengths || "No standout strength identified."}</p>
                        </div>
                        <div className="flex gap-2 text-sm">
                          <ThumbsDown size={15} className="text-red-400 shrink-0 mt-0.5" />
                          <p>{narrative.weaknesses || "No notable weakness identified."}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No AI comparison narrative available for this candidate.</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}

function buildRadarSeries(data: CompareCandidatesDTO) {
  const metrics: { key: keyof (typeof data.radar)[number]; label: string }[] = [
    { key: "semantic", label: "Semantic fit" },
    { key: "skills", label: "Skill match" },
    { key: "experience", label: "Experience" },
    { key: "education", label: "Education" },
    { key: "overall", label: "Overall" },
  ];
  return metrics.map(({ key, label }) => {
    const row: Record<string, string | number> = { metric: label };
    data.radar.forEach((r) => {
      row[r.candidate] = r[key] as number;
    });
    return row;
  });
}
