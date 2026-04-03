"use client";

import useSWR from "swr";
import Link from "next/link";
import { api, Repo } from "@/lib/api";

const fetcher = () => api.repos.list();

function StatusBadge({ indexed }: { indexed: boolean }) {
  return (
    <span
      data-testid="status-badge"
      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
        indexed ? "bg-green-900 text-green-300" : "bg-yellow-900 text-yellow-300"
      }`}
    >
      {indexed ? "Indexed" : "Not indexed"}
    </span>
  );
}

export default function HomePage() {
  const { data: repos, error, isLoading } = useSWR<Repo[]>("/repos", fetcher);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Repositories</h1>
          <p className="text-gray-400 mt-1">Connect repos and let AI agents resolve your issues.</p>
        </div>
        <Link
          href="/repos/new"
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          + Connect Repo
        </Link>
      </div>

      {isLoading && <p data-testid="loading">Loading repos…</p>}
      {error && <p data-testid="error" className="text-red-400">Failed to load repositories.</p>}

      {repos && repos.length === 0 && (
        <div data-testid="empty-state" className="border border-dashed border-gray-700 rounded-lg p-12 text-center">
          <p className="text-gray-500 mb-4">No repositories connected yet.</p>
          <Link href="/repos/new" className="text-indigo-400 hover:text-indigo-300 text-sm">
            Connect your first repo →
          </Link>
        </div>
      )}

      <div className="grid gap-4" data-testid="repo-list">
        {repos?.map((repo) => (
          <Link
            key={repo.id}
            href={`/repos/${repo.id}`}
            data-testid={`repo-card-${repo.id}`}
            className="block border border-gray-800 hover:border-gray-600 rounded-lg p-5 transition-colors bg-gray-900 hover:bg-gray-800"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-semibold text-white">{repo.name}</h2>
                <p className="text-sm text-gray-500 mt-0.5">{repo.github_url}</p>
              </div>
              <StatusBadge indexed={repo.is_indexed} />
            </div>
            <p className="text-xs text-gray-600 mt-3">Owner: {repo.owner_name}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
