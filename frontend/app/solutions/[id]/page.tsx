"use client";

import useSWR from "swr";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, Solution } from "@/lib/api";
import DiffViewer from "@/components/DiffViewer";
import ArmorIQReport from "@/components/ArmorIQReport";

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  pending_review: { label: "Pending Review", cls: "chip-pending" },
  approved:       { label: "Approved",       cls: "chip-indexed" },
  rejected:       { label: "Rejected",       cls: "chip-error" },
};

export default function SolutionReviewPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const router = useRouter();
  const { data: solution, mutate } = useSWR<Solution>(`/solutions/${id}`, () =>
    api.solutions.get(id)
  );
  const [feedback, setFeedback] = useState("");
  const [acting, setActing] = useState(false);

  async function handleApprove() {
    setActing(true);
    try {
      await api.solutions.approve(id);
      mutate();
      router.back();
    } finally {
      setActing(false);
    }
  }

  async function handleReject() {
    setActing(true);
    try {
      await api.solutions.reject(id, feedback);
      mutate();
    } finally {
      setActing(false);
    }
  }

  if (!solution) {
    return (
      <div className="space-y-4 animate-fade-in-up">
        <div className="shimmer h-8 w-48 rounded" />
        <div className="shimmer h-48 rounded-xl" />
        <div className="shimmer h-64 rounded-xl" />
      </div>
    );
  }

  const statusCfg = STATUS_CONFIG[solution.status] ?? STATUS_CONFIG.pending_review;

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="inline-flex items-center gap-2 chip chip-primary mb-3" style={{ fontSize: "0.65rem" }}>
            Solution Review
          </div>
          <h1
            className="font-display font-bold text-2xl tracking-tight"
            style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
          >
            Review{" "}<span className="gradient-text">Proposed Fix</span>
          </h1>
        </div>
        <span
          data-testid="solution-status"
          className={`chip ${statusCfg.cls}`}
        >
          {statusCfg.label}
        </span>
      </div>

      {/* Main layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* Left: diff */}
        <div>
          <div
            className="rounded-xl overflow-hidden"
            style={{ background: "var(--surface-lowest)", border: "1px solid rgba(70,69,85,0.2)" }}
          >
            <div
              className="flex items-center justify-between px-4 py-3"
              style={{ background: "var(--surface-container)", borderBottom: "1px solid rgba(70,69,85,0.2)" }}
            >
              <h2
                className="text-xs uppercase tracking-widest"
                style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
              >
                Patch Diff
              </h2>
              <span
                className="chip chip-primary text-[10px]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                solution/{id.slice(0, 8)}
              </span>
            </div>
            <DiffViewer diff={solution.patch_diff} />
          </div>
        </div>

        {/* Right: ArmorIQ + decision */}
        <div className="space-y-4">
          {/* ArmorIQ Report */}
          <ArmorIQReport report={solution.armoriq_report} />

          {/* Decision panel */}
          {solution.status === "pending_review" && (
            <div
              className="rounded-xl p-5 space-y-4"
              style={{ background: "var(--surface-container)" }}
            >
              <h2
                className="text-xs uppercase tracking-widest"
                style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
              >
                Your Decision
              </h2>

              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Optional feedback for rejection…"
                rows={3}
                className="input-field resize-none text-xs"
                style={{ fontFamily: "var(--font-body)" }}
              />

              <div className="flex gap-3">
                <button
                  onClick={handleApprove}
                  disabled={acting}
                  data-testid="approve-btn"
                  className="flex-1 btn-primary justify-center disabled:opacity-50 disabled:cursor-not-allowed py-2.5"
                >
                  {acting ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : "✓ Approve & Release Bounty"}
                </button>
                <button
                  onClick={handleReject}
                  disabled={acting}
                  data-testid="reject-btn"
                  className="flex-1 btn-ghost justify-center disabled:opacity-50 py-2.5"
                  style={{ borderColor: "rgba(255,180,171,0.3)", color: "var(--error)" }}
                >
                  ✗ Reject
                </button>
              </div>
            </div>
          )}

          {/* Feedback (if rejected) */}
          {solution.owner_feedback && (
            <div
              className="rounded-xl p-4"
              style={{ background: "var(--surface-container)" }}
            >
              <h3
                className="text-[10px] uppercase tracking-widest mb-2"
                style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
              >
                Feedback
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: "var(--on-surface-variant)", fontFamily: "var(--font-body)" }}>
                {solution.owner_feedback}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
