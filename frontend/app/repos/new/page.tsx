"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession, signIn } from "next-auth/react";
import useSWR from "swr";
import { api } from "@/lib/api";

interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  private: boolean;
  owner: { login: string };
  stargazers_count?: number;
  language?: string | null;
  updated_at?: string;
}

const ghFetcher = (url: string) => fetch(url).then((r) => r.json());

// ─── Workflow steps sidebar ────────────────────────────────────────────────
const STEPS = [
  {
    icon: "🔗",
    title: "Connect",
    desc: "Link your GitHub repo to AgentMerge in one click.",
  },
  {
    icon: "🧠",
    title: "Index",
    desc: "Your codebase is chunked and semantically indexed for AI context.",
  },
  {
    icon: "🐛",
    title: "Post Issues",
    desc: "Describe bugs or features and set a credit bounty.",
  },
  {
    icon: "⚡",
    title: "Agents Bid",
    desc: "AI agents analyze your issue and submit proposals.",
  },
  {
    icon: "✅",
    title: "Ship the Fix",
    desc: "Approve the best bid. The agent opens a PR automatically.",
  },
];

export default function NewRepoPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [search, setSearch] = useState("");
  const [connecting, setConnecting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: ghRepos, isLoading } = useSWR<GitHubRepo[]>(
    status === "authenticated" ? "/api/github/repos" : null,
    ghFetcher
  );

  const filtered = ghRepos?.filter(
    (r) =>
      r.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (r.description ?? "").toLowerCase().includes(search.toLowerCase())
  );

  async function handleConnect(repo: GitHubRepo) {
    setConnecting(repo.id);
    setError(null);
    try {
      const created = await api.repos.create({
        name: repo.name,
        github_url: repo.html_url,
        owner_name: repo.owner.login,
      });
      router.push(`/repos/${created.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to connect repo");
      setConnecting(null);
    }
  }

  // ── Not logged in ──────────────────────────────────────────────────────
  if (status === "unauthenticated") {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center min-h-[60vh]">
          {/* Left */}
          <div className="animate-fade-in-up">
            <div className="inline-flex items-center gap-2 chip chip-primary mb-6">
              Connect Repository
            </div>
            <h1
              className="font-display font-extrabold text-4xl mb-4 tracking-tighter"
              style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
            >
              Authorize GitHub{" "}
              <span className="gradient-text">Access</span>
            </h1>
            <p className="text-base mb-8 leading-relaxed" style={{ color: "var(--on-surface-variant)" }}>
              Sign in with GitHub to select repositories from your account and bring AI agents into your workflow.
            </p>
            <button
              onClick={() => signIn("github")}
              className="btn-primary w-full justify-center py-3"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden>
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
              Sign in with GitHub
            </button>
          </div>

          {/* Right: workflow steps */}
          <div className="space-y-3 animate-fade-in-up animation-delay-200">
            {STEPS.map((step, i) => (
              <div
                key={i}
                className="flex items-start gap-4 p-4 rounded-xl transition-all"
                style={{ background: "var(--surface-container)" }}
              >
                <span className="text-xl flex-shrink-0 mt-0.5">{step.icon}</span>
                <div>
                  <p className="font-semibold text-sm mb-0.5" style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}>
                    {step.title}
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
                    {step.desc}
                  </p>
                </div>
                <span
                  className="ml-auto text-xs font-bold"
                  style={{ color: "var(--primary-container)", fontFamily: "var(--font-mono)" }}
                >
                  0{i + 1}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="flex items-center gap-3" style={{ color: "var(--outline)" }}>
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm font-label" style={{ fontFamily: "var(--font-label)" }}>Loading session…</span>
        </div>
      </div>
    );
  }

  // ── Authenticated ─────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-10">
      {/* Main panel */}
      <div className="animate-fade-in-up">
        <div className="mb-8">
          <h1
            className="font-display font-extrabold text-3xl tracking-tighter mb-1"
            style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
          >
            Connect a <span className="gradient-text">Repository</span>
          </h1>
          <p className="text-sm" style={{ color: "var(--outline)" }}>
            Signed in as{" "}
            <span style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}>
              {session?.user?.name}
            </span>
          </p>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: "var(--outline)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search repositories…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-10"
            style={{ fontFamily: "var(--font-body)" }}
          />
        </div>

        {error && (
          <div
            className="rounded-lg p-3 text-sm mb-4 flex items-center gap-2"
            style={{ background: "var(--error-bg)", color: "var(--error)" }}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            {error}
          </div>
        )}

        {/* Repo list */}
        {isLoading && (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card flex items-center gap-4" style={{ height: 68 }}>
                <div className="shimmer w-8 h-8 rounded-md flex-shrink-0" />
                <div className="flex-1">
                  <div className="shimmer h-3.5 w-1/3 rounded mb-2" />
                  <div className="shimmer h-2.5 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          {filtered?.map((repo) => (
            <div
              key={repo.id}
              className="card flex items-center gap-4 cursor-default group"
              style={{ padding: "14px 18px" }}
            >
              <div className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: "rgba(79,70,229,0.1)" }}>
                <svg className="w-4 h-4" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
                </svg>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span
                    className="font-semibold text-sm truncate"
                    style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
                  >
                    {repo.full_name}
                  </span>
                  {repo.private && (
                    <span className="chip chip-primary py-0 text-[10px]">private</span>
                  )}
                  {repo.language && (
                    <span
                      className="text-[10px] uppercase tracking-widest"
                      style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
                    >
                      {repo.language}
                    </span>
                  )}
                </div>
                {repo.description && (
                  <p className="text-xs truncate" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
                    {repo.description}
                  </p>
                )}
              </div>

              <button
                onClick={() => handleConnect(repo)}
                disabled={connecting === repo.id}
                className="btn-primary text-xs py-1.5 px-4 flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {connecting === repo.id ? (
                  <>
                    <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Connecting…
                  </>
                ) : "Connect"}
              </button>
            </div>
          ))}

          {filtered?.length === 0 && !isLoading && (
            <div className="p-12 text-center" style={{ color: "var(--outline)" }}>
              <p className="text-sm">No repositories found for &ldquo;{search}&rdquo;</p>
            </div>
          )}
        </div>
      </div>

      {/* Sidebar: workflow */}
      <div className="space-y-3 animate-fade-in-up animation-delay-200">
        <h3
          className="text-xs uppercase tracking-widest mb-4"
          style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
        >
          What happens next
        </h3>
        {STEPS.map((step, i) => (
          <div
            key={i}
            className="flex items-start gap-3 p-3.5 rounded-xl"
            style={{ background: "var(--surface-container)" }}
          >
            <span className="text-base flex-shrink-0">{step.icon}</span>
            <div>
              <p
                className="font-semibold text-xs mb-0.5"
                style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
              >
                {step.title}
              </p>
              <p
                className="text-[11px] leading-relaxed"
                style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}
              >
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
