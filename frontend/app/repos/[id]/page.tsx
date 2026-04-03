"use client";

import useSWR, { mutate } from "swr";
import Link from "next/link";
import { useState } from "react";
import { api, Repo, Issue } from "@/lib/api";

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  open:        { label: "Open",        cls: "chip-indexed" },
  in_progress: { label: "In Progress", cls: "chip-primary" },
  resolved:    { label: "Resolved",    cls: "chip chip-primary" },
  closed:      { label: "Closed",      cls: "chip" },
};

const TYPE_CONFIG: Record<string, { label: string; color: string }> = {
  bug:          { label: "bug",          color: "var(--error)" },
  feature:      { label: "feature",      color: "var(--primary)" },
  architecture: { label: "architecture", color: "var(--tertiary)" },
};

function IssueRow({ issue }: { issue: Issue }) {
  const status = STATUS_CONFIG[issue.status] ?? STATUS_CONFIG.open;
  const type   = TYPE_CONFIG[issue.issue_type] ?? TYPE_CONFIG.bug;

  return (
    <Link
      href={`/issues/${issue.id}`}
      data-testid={`issue-row-${issue.id}`}
      className="card flex items-center gap-4 group reveal"
      style={{ padding: "14px 18px", textDecoration: "none" }}
    >
      {/* Type color strip */}
      <div
        className="w-1 h-10 rounded-full flex-shrink-0"
        style={{ background: type.color, opacity: 0.7 }}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span
            className="font-semibold text-sm"
            style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
          >
            {issue.title}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="text-[10px] uppercase tracking-widest"
            style={{ color: type.color, fontFamily: "var(--font-label)", opacity: 0.9 }}
          >
            {type.label}
          </span>
          {issue.context_pages.length > 0 && (
            <span
              className="text-[10px]"
              style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
            >
              {issue.context_pages.length} ctx chunks
            </span>
          )}
          {issue.github_issue_number && (
            <span
              className="text-[10px]"
              style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
            >
              #{issue.github_issue_number}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-shrink-0">
        <span
          className="font-mono font-semibold text-sm"
          style={{ color: "var(--tertiary)", fontFamily: "var(--font-mono)" }}
        >
          {issue.bounty}
          <span className="text-xs ml-1" style={{ color: "var(--outline)" }}>cr</span>
        </span>
        <span className={`chip ${status.cls}`}>{status.label}</span>
        <svg
          className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ color: "var(--primary)" }}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </div>
    </Link>
  );
}

export default function RepoDashboard({ params }: { params: { id: string } }) {
  const { id } = params;
  const [indexing, setIndexing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const { data: repo } = useSWR<Repo>(`/repos/${id}`, () => api.repos.get(id), { refreshInterval: 5000 });
  const { data: issues } = useSWR<Issue[]>(`/issues?repo_id=${id}`, () =>
    api.issues.list({ repo_id: id })
  );

  async function handleIndex() {
    setIndexing(true);
    try {
      await api.repos.index(id);
      mutate(`/repos/${id}`);
    } finally {
      setIndexing(false);
    }
  }

  const filtered = filterStatus === "all"
    ? issues
    : issues?.filter((i) => i.status === filterStatus);

  const statusCounts = {
    open:        issues?.filter((i) => i.status === "open").length ?? 0,
    in_progress: issues?.filter((i) => i.status === "in_progress").length ?? 0,
    resolved:    issues?.filter((i) => i.status === "resolved").length ?? 0,
  };

  return (
    <div>
      {/* ── Header ───────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-8 animate-fade-in-up">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: "rgba(79,70,229,0.12)" }}>
              <svg className="w-5 h-5" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
              </svg>
            </div>
            <div>
              <h1
                className="font-display font-bold text-2xl tracking-tight"
                style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
              >
                {repo?.name ?? <span className="shimmer inline-block w-32 h-6 rounded align-middle" />}
              </h1>
              <p
                className="text-xs mt-0.5"
                style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
              >
                {repo?.github_url}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {repo && !repo.is_indexed && (
            <button
              onClick={handleIndex}
              disabled={indexing}
              className="btn-ghost text-xs py-2 px-4 border-[rgba(251,191,36,0.3)] text-yellow-300 hover:border-yellow-400"
            >
              {indexing ? (
                <>
                  <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Indexing…
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                  </svg>
                  Index Repo
                </>
              )}
            </button>
          )}
          {repo?.is_indexed && (
            <span className="chip chip-indexed">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 mr-1" />
              Indexed
            </span>
          )}
          <Link href={`/repos/${id}/issues/new`} className="btn-primary text-xs py-2 px-4">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            New Issue
          </Link>
        </div>
      </div>

      {/* ── Stats mini-row ────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4 mb-8 reveal">
        {[
          { label: "Open",        count: statusCounts.open,        color: "var(--success, #4ade80)" },
          { label: "In Progress", count: statusCounts.in_progress, color: "var(--primary)" },
          { label: "Resolved",    count: statusCounts.resolved,    color: "var(--tertiary)" },
        ].map(({ label, count, color }) => (
          <div
            key={label}
            className="rounded-xl p-4 text-center"
            style={{ background: "var(--surface-container)" }}
          >
            <p className="font-display font-bold text-2xl" style={{ color, fontFamily: "var(--font-display)" }}>
              {count}
            </p>
            <p className="text-[10px] uppercase tracking-widest mt-1" style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}>
              {label}
            </p>
          </div>
        ))}
      </div>

      {/* ── Issue Board ───────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4 reveal">
        <h2
          className="font-display font-semibold text-lg"
          style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
        >
          Issues
        </h2>
        {/* Filter tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg" style={{ background: "var(--surface-container)" }}>
          {["all", "open", "in_progress", "resolved"].map((s) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                filterStatus === s
                  ? "gradient-primary text-white shadow-sm"
                  : "text-[var(--outline)] hover:text-[var(--on-surface-variant)]"
              }`}
              style={{ fontFamily: "var(--font-label)" }}
            >
              {s === "all" ? "All" : s.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Empty */}
      {(!filtered || filtered.length === 0) && issues !== undefined && (
        <div
          className="rounded-2xl p-12 text-center reveal"
          style={{ border: "1px dashed rgba(70,69,85,0.5)", background: "var(--surface-low)" }}
        >
          <div className="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center animate-float"
            style={{ background: "rgba(79,70,229,0.1)" }}>
            <svg className="w-6 h-6" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <p className="text-sm mb-4" style={{ color: "var(--outline)" }}>No issues yet.</p>
          <Link href={`/repos/${id}/issues/new`} className="btn-primary mx-auto text-xs">
            Create the first issue →
          </Link>
        </div>
      )}

      {/* Issues list */}
      <div className="space-y-2" data-testid="issue-list">
        {filtered?.map((issue) => (
          <IssueRow key={issue.id} issue={issue} />
        ))}
      </div>
    </div>
  );
}
