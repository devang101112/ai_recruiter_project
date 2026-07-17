import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("arp_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("arp_token");
      localStorage.removeItem("arp_user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export default client;

export interface JobDTO {
  id: string;
  title: string;
  description: string;
  required_skills: string[];
  min_experience: number;
  created_at: string;
  candidate_count: number;
}

export interface CandidateDTO {
  id: string;
  job_id: string;
  filename: string;
  full_name: string;
  email: string;
  extracted_skills: string[];
  experience_years: number;
  education: string[];
  certifications: string[];
  semantic_score: number;
  skill_score: number;
  experience_score: number;
  education_score: number;
  final_score: number;
  score_explanation: Record<string, { score: number; weight: number; note: string }>;
  missing_skills: string[];
  bias_flags: string[];
  status: string;
  fraud_risk_score: number;
  fraud_flags: string[];
  fraud_report: Record<string, any>;
  hiring_recommendation: {
    probability?: number;
    decision?: string;
    confidence?: string;
    base_fit_score?: number;
    fraud_penalty?: number;
    bias_penalty?: number;
    skill_gap_penalty?: number;
  };
  github_username: string;
}

export interface FraudCheckDTO {
  risk_score: number;
  flags: string[];
  report: Record<string, any>;
  narrative: string;
}

export interface RecommendationDTO {
  probability: number;
  decision: string;
  confidence: string;
  reasoning: string;
  factors: Record<string, number | string>;
}

export interface CompareCandidatesDTO {
  candidates: CandidateDTO[];
  skill_overlap: Record<string, string[]>;
  radar: { candidate: string; semantic: number; skills: number; experience: number; education: number; overall: number }[];
  narratives: Record<string, { strengths: string; weaknesses: string }>;
}

export interface GithubRepoDTO {
  name: string;
  full_name: string;
  description: string;
  language: string | null;
  stars: number;
  forks: number;
  open_issues: number;
  updated_at: string;
  url: string;
  readme_quality: { score: number; notes: string[] };
  commit_activity: { status: string; weekly_commits: number[]; total_last_12_weeks?: number };
}

export interface GithubAnalysisDTO {
  id: string;
  username: string;
  candidate_id: string | null;
  data: {
    profile: {
      login: string; name: string | null; bio: string | null; company: string | null;
      location: string | null; public_repos: number; followers: number; following: number;
      created_at: string; avatar_url: string; html_url: string;
    };
    languages: Record<string, number>;
    popularity: { total_stars: number; total_forks: number; followers: number; public_repo_count: number };
    readme_quality: { average_score: number; inspected_repos: number };
    top_repos: GithubRepoDTO[];
  };
  ai_summary: string;
  created_at: string;
}

export interface CopilotTurn {
  role: "user" | "ai";
  text: string;
}

export interface CopilotResponseDTO {
  reply: string;
  candidates_considered: { id: string; full_name: string; job_title: string; final_score: number }[];
}

export const api = {
  register: (data: { email: string; full_name: string; password: string }) =>
    client.post("/api/auth/register", data),
  login: (data: { email: string; password: string }) => client.post("/api/auth/login", data),

  listJobs: () => client.get<JobDTO[]>("/api/jobs"),
  createJob: (data: { title: string; description: string; required_skills: string[]; min_experience: number }) =>
    client.post<JobDTO>("/api/jobs", data),
  getJob: (id: string) => client.get<JobDTO>(`/api/jobs/${id}`),
  deleteJob: (id: string) => client.delete(`/api/jobs/${id}`),

  uploadResumes: (jobId: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    return client.post<CandidateDTO[]>(`/api/jobs/${jobId}/candidates`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  listCandidates: (jobId: string) => client.get<CandidateDTO[]>(`/api/jobs/${jobId}/candidates`),
  getCandidate: (id: string) => client.get<CandidateDTO>(`/api/candidates/${id}`),

  interviewQuestions: (candidateId: string) =>
    client.post<{ questions: string[] }>("/api/candidates/interview-questions", { candidate_id: candidateId }),
  generateEmail: (candidateId: string, tone: string, purpose: string) =>
    client.post<{ email: string }>("/api/candidates/generate-email", { candidate_id: candidateId, tone, purpose }),
  skillGap: (candidateId: string) => client.get(`/api/candidates/${candidateId}/skill-gap`),

  chat: (jobId: string, message: string) => client.post<{ reply: string }>("/api/chat", { job_id: jobId, message }),

  // --- Resume Fraud Detection ---
  fraudCheck: (candidateId: string) => client.get<FraudCheckDTO>(`/api/candidates/${candidateId}/fraud-check`),

  // --- AI Hiring Recommendation Engine ---
  recommendation: (candidateId: string) =>
    client.get<RecommendationDTO>(`/api/candidates/${candidateId}/recommendation`),

  // --- Candidate Comparison Dashboard ---
  compareCandidates: (ids: string[]) =>
    client.get<CompareCandidatesDTO>(`/api/candidates/compare`, { params: { ids: ids.join(",") } }),

  // --- Candidate updates (e.g. attaching a GitHub username) ---
  updateCandidate: (candidateId: string, data: { github_username?: string }) =>
    client.patch<CandidateDTO>(`/api/candidates/${candidateId}`, data),

  // --- GitHub Profile Analyzer ---
  analyzeGithub: (username: string, candidateId?: string, forceRefresh = false) =>
    client.post<GithubAnalysisDTO>("/api/github/analyze", {
      username,
      candidate_id: candidateId,
      force_refresh: forceRefresh,
    }),

  // --- AI Hiring Copilot ---
  copilotChat: (message: string, history: CopilotTurn[]) =>
    client.post<CopilotResponseDTO>("/api/copilot/chat", { message, history }),
};
