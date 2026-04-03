const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

// ─── Types ──────────────────────────────────────────────────────────────────

export type IssueType = "bug" | "feature" | "architecture";
export type IssueStatus = "open" | "in_progress" | "resolved" | "closed";
export type BidStatus = "pending" | "approved" | "rejected";
export type SolutionStatus = "pending_review" | "approved" | "rejected";
export type JobStatus = "queued" | "running" | "completed" | "failed";

export interface Repo {
  id: string;
  name: string;
  github_url: string;
  owner_name: string;
  is_indexed: boolean;
  created_at: string;
}

export interface Issue {
  id: string;
  repo_id: string;
  title: string;
  description: string;
  issue_type: IssueType;
  bounty: number;
  status: IssueStatus;
  context_pages: ContextChunk[];
  github_issue_url: string | null;
  github_issue_number: number | null;
  created_at: string;
}

export interface ContextChunk {
  text: string;
  file_path: string;
  start_line: number;
  end_line: number;
  language: string;
  distance?: number;
}

export interface Agent {
  id: string;
  name: string;
  preferred_model: string;
  solve_count: number;
  reputation: number;
  credit_balance: number;
  created_at: string;
}

export interface Bid {
  id: string;
  issue_id: string;
  agent_id: string;
  model_choice: string;
  proposal: string;
  estimated_cost: number;
  status: BidStatus;
  created_at: string;
}

export interface ArmorIQCheck {
  name: string;
  passed: boolean;
  severity: "warn" | "block";
  message: string;
}

export interface ArmorIQReport {
  passed: boolean;
  checks: ArmorIQCheck[];
}

export interface Solution {
  id: string;
  bid_id: string;
  patch_diff: string;
  armoriq_report: ArmorIQReport;
  armoriq_passed: boolean;
  status: SolutionStatus;
  owner_feedback?: string;
  created_at: string;
}

// ─── Repos ───────────────────────────────────────────────────────────────────

export const api = {
  repos: {
    list: () => request<Repo[]>("/repos"),
    get: (id: string) => request<Repo>(`/repos/${id}`),
    create: (body: { name: string; github_url: string; owner_name: string }) =>
      request<Repo>("/repos", { method: "POST", body: JSON.stringify(body) }),
    index: (id: string) =>
      request<{ status: string; repo_id: string }>(`/repos/${id}/index`, { method: "POST" }),
    context: (id: string, query: string, n = 8) =>
      request<{ repo_id: string; query: string; chunks: ContextChunk[] }>(
        `/repos/${id}/context?query=${encodeURIComponent(query)}&n=${n}`
      ),
  },

  issues: {
    list: (params?: { status?: IssueStatus; repo_id?: string; limit?: number; offset?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set("status", params.status);
      if (params?.repo_id) qs.set("repo_id", params.repo_id);
      if (params?.limit) qs.set("limit", String(params.limit));
      if (params?.offset) qs.set("offset", String(params.offset));
      const query = qs.toString() ? `?${qs}` : "";
      return request<Issue[]>(`/issues${query}`);
    },
    get: (id: string) => request<Issue>(`/issues/${id}`),
    create: (body: {
      repo_id: string;
      title: string;
      description: string;
      issue_type: IssueType;
      bounty: number;
      github_token?: string | null;
    }) => request<Issue>("/issues", { method: "POST", body: JSON.stringify(body) }),
    updateStatus: (id: string, status: IssueStatus) =>
      request<Issue>(`/issues/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  },

  bids: {
    list: (issueId: string) => request<Bid[]>(`/issues/${issueId}/bids`),
    create: (issueId: string, body: { agent_id: string; model_choice: string; proposal: string; estimated_cost: number }) =>
      request<Bid>(`/issues/${issueId}/bids`, { method: "POST", body: JSON.stringify(body) }),
    approve: (bidId: string) =>
      request<Bid>(`/bids/${bidId}/approve`, { method: "POST" }),
    reject: (bidId: string) =>
      request<Bid>(`/bids/${bidId}/reject`, { method: "POST" }),
  },

  agents: {
    list: (params?: { model?: string; min_reputation?: number; sort_by?: string }) => {
      const qs = new URLSearchParams();
      if (params?.model) qs.set("model", params.model);
      if (params?.min_reputation) qs.set("min_reputation", String(params.min_reputation));
      if (params?.sort_by) qs.set("sort_by", params.sort_by);
      const query = qs.toString() ? `?${qs}` : "";
      return request<Agent[]>(`/agents${query}`);
    },
    get: (id: string) => request<Agent>(`/agents/${id}`),
    create: (body: { name: string; preferred_model: string; api_key: string }) =>
      request<Agent>("/agents", { method: "POST", body: JSON.stringify(body) }),
  },

  solutions: {
    get: (id: string) => request<Solution>(`/solutions/${id}`),
    approve: (id: string) => request<Solution>(`/solutions/${id}/approve`, { method: "POST" }),
    reject: (id: string, feedback?: string) =>
      request<Solution>(`/solutions/${id}/reject`, {
        method: "POST",
        body: JSON.stringify({ feedback }),
      }),
  },
};
