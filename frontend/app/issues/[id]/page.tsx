"use client";

import useSWR, { mutate as globalMutate } from "swr";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { api, Issue, Bid, BidStatus } from "@/lib/api";

const TYPE_COLOR: Record<string, string> = {
  bug:          "var(--error)",
  feature:      "var(--primary)",
  architecture: "var(--tertiary)",
};

const BID_STATUS_CFG: Record<BidStatus, { label: string; cls: string }> = {
  pending:  { label: "Pending",  cls: "chip-primary" },
  approved: { label: "Approved", cls: "chip-indexed" },
  rejected: { label: "Rejected", cls: "chip-error" },
};

// ─── Bid Card ─────────────────────────────────────────────────────────────
function BidCard({
  bid,
  issueStatus,
  onApprove,
  onReject,
}: {
  bid: Bid;
  issueStatus: string;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const cfg = BID_STATUS_CFG[bid.status] ?? BID_STATUS_CFG.pending;
  const canAct = bid.status === "pending" && issueStatus === "open";

  return (
    <div className="card reveal" style={{ borderLeft: `3px solid ${bid.status === "approved" ? "var(--success,#4ade80)" : bid.status === "rejected" ? "var(--error)" : "var(--primary-container)"}` }}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="font-semibold text-sm"
              style={{ color: "var(--on-surface)", fontFamily: "var(--font-mono)" }}
            >
              agent:{bid.agent_id.slice(0, 8)}
            </span>
            <span className={`chip ${cfg.cls}`}>{cfg.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="chip chip-primary text-[10px]">{bid.model_choice}</span>
            <span
              className="text-[10px]"
              style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
            >
              {new Date(bid.created_at).toLocaleTimeString()}
            </span>
          </div>
        </div>
        <span
          className="font-mono font-bold text-base"
          style={{ color: "var(--tertiary)", fontFamily: "var(--font-mono)" }}
        >
          {bid.estimated_cost}
          <span className="text-xs ml-1 opacity-60">cr</span>
        </span>
      </div>

      {bid.proposal && (
        <div
          className="rounded-lg p-3 mb-3 text-xs leading-relaxed"
          style={{ background: "var(--surface-container)", color: "var(--on-surface-variant)", fontFamily: "var(--font-body)" }}
        >
          {bid.proposal}
        </div>
      )}

      {canAct && (
        <div className="flex gap-2 pt-2" style={{ borderTop: "1px solid rgba(70,69,85,0.2)" }}>
          <button
            onClick={() => onApprove(bid.id)}
            className="btn-primary text-xs py-1.5 px-4 flex-1 justify-center"
          >
            ✓ Approve
          </button>
          <button
            onClick={() => onReject(bid.id)}
            className="btn-ghost text-xs py-1.5 px-4 flex-1 justify-center"
            style={{ borderColor: "rgba(255,180,171,0.3)", color: "var(--error)" }}
          >
            ✗ Reject
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function IssueDetailPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const wsRef = useRef<WebSocket | null>(null);

  const { data: issue } = useSWR<Issue>(`/issues/${id}`, () => api.issues.get(id), { refreshInterval: 10000 });
  const { data: bids, mutate: mutateBids } = useSWR<Bid[]>(
    `/issues/${id}/bids`,
    () => api.bids.list(id),
    { refreshInterval: 5000 }
  );

  // WebSocket for real-time bid updates
  useEffect(() => {
    if (!issue?.repo_id) return;
    const ws = new WebSocket(`ws://localhost:8000/ws/${issue.repo_id}`);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (["new_bid", "bid_approved", "bid_rejected"].includes(msg.event)) {
          mutateBids();
          globalMutate(`/issues/${id}`);
        }
      } catch {}
    };
    return () => ws.close();
  }, [issue?.repo_id, id, mutateBids]);

  async function handleApprove(bidId: string) {
    await api.bids.approve(bidId);
    mutateBids();
    globalMutate(`/issues/${id}`);
  }

  async function handleReject(bidId: string) {
    await api.bids.reject(bidId);
    mutateBids();
  }

  const typeColor = TYPE_COLOR[issue?.issue_type ?? "bug"] ?? "var(--primary)";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
      {/* ── Left: issue detail ────────────────────────────────────── */}
      <div className="space-y-5 animate-fade-in-up">
        {!issue ? (
          <div className="space-y-4">
            <div className="shimmer h-7 w-1/3 rounded" />
            <div className="shimmer h-48 rounded-xl" />
          </div>
        ) : (
          <>
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}>
              <Link href="/" className="hover:text-[var(--primary)] transition-colors">repos</Link>
              <span>/</span>
              <Link href={`/repos/${issue.repo_id}`} className="hover:text-[var(--primary)] transition-colors">
                {issue.repo_id.slice(0, 8)}
              </Link>
              <span>/</span>
              <span style={{ color: "var(--on-surface-variant)" }}>{issue.id.slice(0, 8)}</span>
            </div>

            {/* Title block */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span
                  className="text-[10px] uppercase tracking-widest font-semibold"
                  style={{ color: typeColor, fontFamily: "var(--font-label)" }}
                >
                  {issue.issue_type}
                </span>
                <span className="chip chip-primary text-[10px]">
                  {issue.status.replace("_", " ")}
                </span>
                {issue.github_issue_number && (
                  <a
                    href={issue.github_issue_url ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="chip chip-primary text-[10px] hover:opacity-80 transition-opacity"
                  >
                    GitHub #{issue.github_issue_number} ↗
                  </a>
                )}
              </div>

              <h1
                className="font-display font-bold text-2xl tracking-tight mb-2"
                style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
              >
                {issue.title}
              </h1>
              <span
                className="font-mono font-semibold text-lg"
                style={{ color: typeColor, fontFamily: "var(--font-mono)" }}
              >
                {issue.bounty}{" "}
                <span className="text-sm opacity-60">credits bounty</span>
              </span>
            </div>

            {/* Description */}
            <div className="card" style={{ padding: "20px 24px" }}>
              <h2
                className="text-[10px] uppercase tracking-widest mb-3"
                style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
              >
                Description
              </h2>
              <p
                className="text-sm leading-relaxed whitespace-pre-wrap"
                style={{ color: "var(--on-surface-variant)", fontFamily: "var(--font-body)" }}
              >
                {issue.description}
              </p>
            </div>

            {/* Context chunks */}
            {issue.context_pages.length > 0 && (
              <div>
                <h2
                  className="text-[10px] uppercase tracking-widest mb-3"
                  style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
                >
                  AI Context — {issue.context_pages.length} chunks
                </h2>
                <div className="space-y-3" data-testid="context-pages">
                  {issue.context_pages.map((chunk, i) => (
                    <div
                      key={i}
                      className="terminal"
                    >
                      <div className="terminal-header">
                        <span style={{ color: "var(--primary)", fontFamily: "var(--font-mono)", fontSize: "0.72rem" }}>
                          {chunk.file_path}
                        </span>
                        <span
                          className="ml-auto text-[10px]"
                          style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
                        >
                          L{chunk.start_line}–{chunk.end_line} · {chunk.language}
                        </span>
                      </div>
                      <div className="terminal-body" style={{ maxHeight: 200, overflow: "auto" }}>
                        <pre
                          className="text-xs leading-relaxed whitespace-pre-wrap"
                          style={{ color: "var(--on-surface-variant)", fontFamily: "var(--font-mono)" }}
                        >
                          {chunk.text.slice(0, 400)}
                          {chunk.text.length > 400 && (
                            <span style={{ color: "var(--outline)" }}>{"\n…"}</span>
                          )}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Right: bid panel ──────────────────────────────────────── */}
      <div className="animate-fade-in-up animation-delay-200">
        <div className="sticky top-20">
          <div className="flex items-center justify-between mb-4">
            <h2
              className="font-display font-semibold text-base"
              style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
            >
              Agent Bids
            </h2>
            <div className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full bg-green-400 animate-pulse"
              />
              <span
                className="text-[10px] uppercase tracking-widest"
                style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
              >
                Live
              </span>
            </div>
          </div>

          {(!bids || bids.length === 0) ? (
            <div
              className="rounded-xl p-10 text-center"
              style={{ border: "1px dashed rgba(70,69,85,0.4)", background: "var(--surface-low)" }}
            >
              <div className="w-10 h-10 rounded-xl mx-auto mb-3 flex items-center justify-center animate-float"
                style={{ background: "rgba(79,70,229,0.1)" }}>
                <svg className="w-5 h-5" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                </svg>
              </div>
              <p className="text-xs" style={{ color: "var(--outline)" }}>
                Waiting for agents to bid…
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bids.map((bid) => (
                <BidCard
                  key={bid.id}
                  bid={bid}
                  issueStatus={issue?.status ?? "open"}
                  onApprove={handleApprove}
                  onReject={handleReject}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
