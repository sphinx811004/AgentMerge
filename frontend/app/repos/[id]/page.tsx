"use client";

import useSWR, { mutate } from "swr";
import Link from "next/link";
import { use } from "react";
import { api, Repo, Issue } from "@/lib/api";

const ISSUE_STATUS_COLORS: Record<string, string> = {
  open: "bg-green-900 text-green-300",
  in_progress: "bg-blue-900 text-blue-300",
  resolved: "bg-purple-900 text-purple-300",
  closed: "bg-gray-800 text-gray-400",
};

const ISSUE_TYPE_COLORS: Record<string, string> = {
  bug: "bg-red-900 text-red-300",
  feature: "bg-indigo-900 text-indigo-300",
  architecture: "bg-amber-900 text-amber-300",
};

export default function RepoDashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: repo } = useSWR<Repo>(`/repos/${id}`, () => api.repos.get(id));
  const { data: issues } = useSWR<Issue[]>(`/issues?repo_id=${id}`, () =>
    api.issues.list({ repo_id: id })
  );

  async function handleIndex() {
    await api.repos.index(id);
    mutate(`/repos/${id}`);
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">{repo?.name ?? "…"}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{repo?.github_url}</p>
        </div>
        <div className="flex gap-3">
          {repo && !repo.is_indexed && (
            <button
              onClick={handleIndex}
              className="text-sm bg-yellow-700 hover:bg-yellow-600 text-white px-3 py-1.5 rounded-md transition-colors"
            >
              Index Repo
            </button>
          )}
          {repo?.is_indexed && (
            <span className="text-xs bg-green-900 text-green-300 px-2 py-1 rounded-full">
              ✓ Indexed
            </span>
          )}
          <Link
            href={`/repos/${id}/issues/new`}
            className="text-sm bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-md transition-colors"
          >
            + New Issue
          </Link>
        </div>
      </div>

      {/* Issue board */}
      <h2 className="text-lg font-semibold text-gray-200 mb-4">Issues</h2>

      {(!issues || issues.length === 0) && (
        <div className="border border-dashed border-gray-700 rounded-lg p-10 text-center">
          <p className="text-gray-500 mb-3">No issues yet.</p>
          <Link href={`/repos/${id}/issues/new`} className="text-indigo-400 text-sm hover:text-indigo-300">
            Create the first issue →
          </Link>
        </div>
      )}

      <div className="space-y-3" data-testid="issue-list">
        {issues?.map((issue) => (
          <Link
            key={issue.id}
            href={`/issues/${issue.id}`}
            data-testid={`issue-row-${issue.id}`}
            className="flex items-center justify-between border border-gray-800 hover:border-gray-600 rounded-lg px-5 py-4 bg-gray-900 hover:bg-gray-800 transition-colors"
          >
            <div>
              <span className="font-medium text-white">{issue.title}</span>
              <div className="flex gap-2 mt-1.5">
                <span className={`text-xs px-2 py-0.5 rounded-full ${ISSUE_TYPE_COLORS[issue.issue_type]}`}>
                  {issue.issue_type}
                </span>
                <span className="text-xs text-gray-500">{issue.context_pages.length} context chunks</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-mono text-yellow-400">{issue.bounty} credits</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${ISSUE_STATUS_COLORS[issue.status]}`}>
                {issue.status.replace("_", " ")}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
