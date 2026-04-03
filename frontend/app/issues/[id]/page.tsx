"use client";

import useSWR from "swr";
import { use } from "react";
import { api, Issue, Bid } from "@/lib/api";
import IssueBidPanel from "@/components/IssueBidPanel";

export default function IssueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: issue } = useSWR<Issue>(`/issues/${id}`, () => api.issues.get(id));
  const { data: bids, mutate: mutateBids } = useSWR<Bid[]>(
    `/issues/${id}/bids`,
    () => api.bids.list(id)
  );

  const TYPE_COLORS: Record<string, string> = {
    bug: "bg-red-900 text-red-300",
    feature: "bg-indigo-900 text-indigo-300",
    architecture: "bg-amber-900 text-amber-300",
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Left: issue detail */}
      <div className="lg:col-span-2 space-y-6">
        {!issue ? (
          <p className="text-gray-500">Loading…</p>
        ) : (
          <>
            <div>
              <div className="flex items-start gap-3 mb-3">
                <span className={`text-xs px-2 py-0.5 rounded-full ${TYPE_COLORS[issue.issue_type]}`}>
                  {issue.issue_type}
                </span>
                <span className="text-xs bg-gray-800 text-gray-300 px-2 py-0.5 rounded-full">
                  {issue.status.replace("_", " ")}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white">{issue.title}</h1>
              <p className="text-yellow-400 font-mono text-sm mt-1">{issue.bounty} credits bounty</p>
            </div>

            <div className="border border-gray-800 rounded-lg p-5 bg-gray-900">
              <h2 className="text-sm font-semibold text-gray-400 mb-3">Description</h2>
              <p className="text-gray-300 whitespace-pre-wrap text-sm">{issue.description}</p>
            </div>

            {issue.context_pages.length > 0 && (
              <div className="border border-gray-800 rounded-lg p-5 bg-gray-900">
                <h2 className="text-sm font-semibold text-gray-400 mb-3">
                  Context Pages ({issue.context_pages.length} chunks)
                </h2>
                <div className="space-y-3" data-testid="context-pages">
                  {issue.context_pages.map((chunk, i) => (
                    <div key={i} className="bg-gray-950 rounded-md p-3">
                      <p className="text-xs text-indigo-400 mb-1 font-mono">
                        {chunk.file_path}:{chunk.start_line}–{chunk.end_line}
                      </p>
                      <pre className="text-xs text-gray-400 overflow-x-auto whitespace-pre-wrap">
                        {chunk.text.slice(0, 300)}{chunk.text.length > 300 ? "…" : ""}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right: bid panel */}
      <div>
        {issue && (
          <IssueBidPanel
            issueId={id}
            repoId={issue.repo_id}
            bids={bids ?? []}
            issueStatus={issue.status}
            onBidChange={() => mutateBids()}
          />
        )}
      </div>
    </div>
  );
}
