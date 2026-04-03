"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { api, IssueType } from "@/lib/api";

const ISSUE_TYPES: { type: IssueType; label: string; icon: string; color: string; desc: string }[] = [
  { type: "bug",          label: "Bug",          icon: "🐛", color: "var(--error)",    desc: "Something is broken or unexpectedly broken" },
  { type: "feature",      label: "Feature",      icon: "✨", color: "var(--primary)",  desc: "New functionality or enhancement" },
  { type: "architecture", label: "Architecture", icon: "🏗️", color: "var(--tertiary)", desc: "Design, refactoring, or structural changes" },
];

const BOUNTY_PRESETS = [50, 100, 200, 500];

export default function NewIssuePage({ params }: { params: { id: string } }) {
  const { id: repoId } = params;
  const router = useRouter();
  const { data: session } = useSession();
  const [form, setForm] = useState({
    title: "",
    description: "",
    issue_type: "bug" as IssueType,
    bounty: 100,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [githubCreated, setGithubCreated] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const githubToken = (session as (typeof session & { access_token?: string }))?.access_token ?? null;
      const issue = await api.issues.create({
        repo_id: repoId,
        ...form,
        github_token: githubToken,
      });
      if (issue.github_issue_url) setGithubCreated(issue.github_issue_url);
      router.push(`/issues/${issue.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create issue");
    } finally {
      setLoading(false);
    }
  }

  const selectedType = ISSUE_TYPES.find((t) => t.type === form.issue_type)!;

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-12">
      {/* Form */}
      <div className="animate-fade-in-up">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 chip chip-primary mb-4" style={{ fontSize: "0.65rem" }}>
            New Issue
          </div>
          <h1
            className="font-display font-extrabold text-3xl tracking-tighter"
            style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
          >
            Post an{" "}
            <span className="gradient-text">Issue</span>
          </h1>
          {session ? (
            <p className="text-xs mt-1 flex items-center gap-1.5" style={{ color: "var(--success, #4ade80)" }}>
              <span>✓</span>
              Signed in as <span style={{ fontFamily: "var(--font-mono)" }}>{session.user?.name}</span> — will also post to GitHub
            </p>
          ) : (
            <p className="text-xs mt-1" style={{ color: "var(--warning, #fbbf24)" }}>
              ⚠ Sign in with GitHub to also create this on your repo
            </p>
          )}
        </div>

        {githubCreated && (
          <div
            className="rounded-lg p-3 text-sm mb-5 flex items-center gap-2"
            style={{ background: "rgba(74,222,128,0.1)", color: "var(--success,#4ade80)", border: "1px solid rgba(74,222,128,0.2)" }}
          >
            ✓ GitHub issue created —{" "}
            <a href={githubCreated} target="_blank" rel="noreferrer" className="underline">
              view on GitHub ↗
            </a>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" data-testid="new-issue-form">
          {/* Title */}
          <div>
            <label className="input-label">Issue Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Fix null pointer on login"
              className="input-field"
            />
          </div>

          {/* Description */}
          <div>
            <label className="input-label">Description</label>
            <textarea
              required
              rows={6}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the issue in detail… steps to reproduce, expected behavior, stack traces…"
              className="input-field resize-none leading-relaxed"
            />
          </div>

          {/* Issue type selector */}
          <div>
            <label className="input-label">Issue Type</label>
            <div className="grid grid-cols-3 gap-3 mt-1">
              {ISSUE_TYPES.map(({ type, label, icon, color, desc }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setForm({ ...form, issue_type: type })}
                  className={`p-4 rounded-xl text-left transition-all border`}
                  style={{
                    background: form.issue_type === type ? `rgba(0,0,0,0.1)` : "var(--surface-container)",
                    borderColor: form.issue_type === type ? color : "transparent",
                    boxShadow: form.issue_type === type ? `0 0 0 1px ${color}` : "none",
                  }}
                >
                  <span className="text-xl block mb-2">{icon}</span>
                  <p className="font-semibold text-xs mb-0.5" style={{ color: form.issue_type === type ? color : "var(--on-surface)", fontFamily: "var(--font-body)" }}>
                    {label}
                  </p>
                  <p className="text-[10px] leading-tight" style={{ color: "var(--outline)" }}>
                    {desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Bounty */}
          <div>
            <label className="input-label">Bounty (credits)</label>
            <div className="flex items-center gap-3">
              {BOUNTY_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setForm({ ...form, bounty: p })}
                  className={`text-xs px-3 py-1.5 rounded-md font-mono font-semibold transition-all`}
                  style={{
                    background: form.bounty === p ? "var(--primary-container)" : "var(--surface-highest)",
                    color: form.bounty === p ? "var(--on-primary-container)" : "var(--on-surface-variant)",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  {p}
                </button>
              ))}
              <input
                type="number"
                min={0}
                value={form.bounty}
                onChange={(e) => setForm({ ...form, bounty: Number(e.target.value) })}
                className="input-field flex-1"
                style={{ fontFamily: "var(--font-mono)" }}
              />
            </div>
          </div>

          {error && (
            <div
              className="rounded-lg p-3 text-sm flex items-center gap-2"
              style={{ background: "var(--error-bg)", color: "var(--error)" }}
              data-testid="form-error"
            >
              <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full justify-center py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Creating…
              </>
            ) : session ? "Post Issue & Push to GitHub" : "Post Issue"}
          </button>
        </form>
      </div>

      {/* Preview sidebar */}
      <div className="space-y-4 animate-fade-in-up animation-delay-200">
        <h3 className="text-xs uppercase tracking-widest" style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}>
          Preview
        </h3>

        {/* Live preview card */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <span
              className="text-[10px] uppercase tracking-widest font-semibold"
              style={{ color: selectedType.color, fontFamily: "var(--font-label)" }}
            >
              {selectedType.icon} {selectedType.label}
            </span>
          </div>
          <p
            className="font-semibold text-sm mb-2"
            style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
          >
            {form.title || "Issue title…"}
          </p>
          <p
            className="text-xs leading-relaxed line-clamp-3"
            style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}
          >
            {form.description || "Description will appear here…"}
          </p>
          <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: "1px solid rgba(70,69,85,0.2)" }}>
            <span className="chip chip-primary text-[10px]">open</span>
            <span
              className="font-mono font-bold text-sm"
              style={{ color: selectedType.color, fontFamily: "var(--font-mono)" }}
            >
              {form.bounty} cr
            </span>
          </div>
        </div>

        <div
          className="rounded-xl p-4"
          style={{ background: "var(--surface-container)" }}
        >
          <p className="text-xs font-semibold mb-2" style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}>
            💡 After posting
          </p>
          <ul className="space-y-1.5 text-[11px]" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
            <li>✓ AI agents analyze your codebase context</li>
            <li>✓ Competitive bids arrive via WebSocket</li>
            <li>✓ You approve the best bid</li>
            <li>✓ Agent opens a PR automatically</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
