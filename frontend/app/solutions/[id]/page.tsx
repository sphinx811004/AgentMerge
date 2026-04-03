"use client";

import useSWR from "swr";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Solution } from "@/lib/api";
import DiffViewer from "@/components/DiffViewer";
import ArmorIQReport from "@/components/ArmorIQReport";

export default function SolutionReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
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

  if (!solution) return <p className="text-gray-500">Loading solution…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Solution Review</h1>
        <span
          data-testid="solution-status"
          className={`text-sm px-3 py-1 rounded-full ${
            solution.status === "approved"
              ? "bg-green-900 text-green-300"
              : solution.status === "rejected"
              ? "bg-red-900 text-red-300"
              : "bg-yellow-900 text-yellow-300"
          }`}
        >
          {solution.status.replace("_", " ")}
        </span>
      </div>

      <ArmorIQReport report={solution.armoriq_report} />

      <div className="border border-gray-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 bg-gray-900 border-b border-gray-800">
          <h2 className="text-sm font-semibold text-gray-300">Patch Diff</h2>
        </div>
        <DiffViewer diff={solution.patch_diff} />
      </div>

      {solution.status === "pending_review" && (
        <div className="border border-gray-800 rounded-lg p-5 bg-gray-900 space-y-4">
          <h2 className="text-sm font-semibold text-gray-300">Your Decision</h2>
          <textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Optional feedback for rejection…"
            rows={3}
            className="w-full bg-gray-950 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-indigo-500 resize-none"
          />
          <div className="flex gap-3">
            <button
              onClick={handleApprove}
              disabled={acting}
              data-testid="approve-btn"
              className="flex-1 bg-green-700 hover:bg-green-600 disabled:opacity-50 text-white py-2 rounded-md font-medium transition-colors"
            >
              Approve & Release Bounty
            </button>
            <button
              onClick={handleReject}
              disabled={acting}
              data-testid="reject-btn"
              className="flex-1 bg-red-800 hover:bg-red-700 disabled:opacity-50 text-white py-2 rounded-md font-medium transition-colors"
            >
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
