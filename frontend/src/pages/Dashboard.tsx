import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Plus, Briefcase, Users, X } from "lucide-react";
import Shell from "../components/Shell";
import { SkeletonCard } from "../components/Skeleton";
import { api } from "../api/client";

export default function Dashboard() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: jobs, isLoading } = useQuery({
    queryKey: ["jobs"],
    queryFn: async () => (await api.listJobs()).data,
  });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");
  const [minExp, setMinExp] = useState(0);

  const createJob = useMutation({
    mutationFn: () =>
      api.createJob({
        title,
        description,
        required_skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
        min_experience: Number(minExp),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      setOpen(false);
      setTitle("");
      setDescription("");
      setSkills("");
      setMinExp(0);
      navigate(`/jobs/${res.data.id}`);
    },
  });

  const totalCandidates = (jobs || []).reduce((sum, j) => sum + j.candidate_count, 0);

  return (
    <Shell>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">Recruiting Dashboard</h1>
            <p className="text-sm text-slate-400">Manage job postings and AI-ranked candidates</p>
          </div>
          <button
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-brand-500/30 transition"
          >
            <Plus size={16} /> New Job
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <StatCard icon={<Briefcase size={18} />} label="Open positions" value={jobs?.length ?? 0} />
          <StatCard icon={<Users size={18} />} label="Total candidates" value={totalCandidates} />
          <StatCard
            icon={<Users size={18} />}
            label="Avg. candidates / job"
            value={jobs?.length ? Math.round(totalCandidates / jobs.length) : 0}
          />
        </div>

        <h2 className="text-sm font-semibold text-slate-500 mb-3">Job Postings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {isLoading &&
            Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}

          {!isLoading && jobs?.length === 0 && (
            <div className="col-span-full text-center py-16 text-slate-400 text-sm border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
              No job postings yet. Create your first one to start ranking candidates.
            </div>
          )}

          {jobs?.map((job, i) => (
            <motion.div
              key={job.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              onClick={() => navigate(`/jobs/${job.id}`)}
              className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 p-5 hover:shadow-lg hover:-translate-y-0.5 transition bg-white dark:bg-slate-900/40"
            >
              <div className="flex items-start justify-between">
                <h3 className="font-semibold">{job.title}</h3>
                <span className="text-[11px] bg-brand-50 dark:bg-brand-900/50 text-brand-600 dark:text-brand-300 px-2 py-1 rounded-full font-medium">
                  {job.candidate_count} candidates
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-2 line-clamp-2">{job.description}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {job.required_skills.slice(0, 4).map((s) => (
                  <span key={s} className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                    {s}
                  </span>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-surface-dark rounded-2xl w-full max-w-lg p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold">Create Job Posting</h3>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Job title (e.g. Senior Backend Engineer)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Paste full job description here..."
                rows={5}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
              />
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="Required skills, comma separated (e.g. python, react, aws)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div>
                <label className="text-xs font-medium text-slate-500">Minimum experience (years)</label>
                <input
                  type="number"
                  min={0}
                  value={minExp}
                  onChange={(e) => setMinExp(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <button
                disabled={!title || !description || createJob.isPending}
                onClick={() => createJob.mutate()}
                className="w-full bg-brand-500 hover:bg-brand-600 text-white rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50"
              >
                {createJob.isPending ? "Creating..." : "Create job"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </Shell>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40">
      <div className="flex items-center gap-2 text-slate-400 text-xs font-medium mb-2">
        {icon} {label}
      </div>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}
