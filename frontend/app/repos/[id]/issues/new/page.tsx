"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { api, IssueType } from "@/lib/api";

const ISSUE_TYPES: IssueType[] = ["bug", "feature", "architecture"];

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
      // Forward the GitHub access_token so the backend can create a real GitHub issue
      const githubToken = (session as (typeof session & { access_token?: string }))
        ?.access_token ?? null;

      const issue = await api.issues.create({
        repo_id: repoId,
        ...form,
        github_token: githubToken,
      });

      if (issue.github_issue_url) {
        setGithubCreated(issue.github_issue_url);
      }

      router.push(`/issues/${issue.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create issue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold text-white mb-1">New Issue</h1>
      {session ? (
        <p className="text-xs text-green-400 mb-5">
          ✓ Signed in as <span className="font-medium">{session.user?.name}</span> — issue will also be created on GitHub
        </p>
      ) : (
        <p className="text-xs text-yellow-500 mb-5">
          Sign in with GitHub to also create this issue on your repo
        </p>
      )}

      {githubCreated && (
        <div className="mb-4 p-3 bg-green-900/30 border border-green-700 rounded-md text-sm text-green-300">
          ✓ GitHub issue created:{" "}
          <a href={githubCreated} target="_blank" rel="noreferrer" className="underline">
            {githubCreated}
          </a>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" data-testid="new-issue-form">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Title</label>
          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Fix null pointer on login"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Description</label>
          <textarea
            required
            rows={5}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe the issue in detail…"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        <div className="flex gap-4">
          <div className="flex-1">
            <label className="block text-sm text-gray-400 mb-1">Type</label>
            <select
              value={form.issue_type}
              onChange={(e) => setForm({ ...form, issue_type: e.target.value as IssueType })}
              className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
            >
              {ISSUE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm text-gray-400 mb-1">Bounty (credits)</label>
            <input
              type="number"
              min={0}
              value={form.bounty}
              onChange={(e) => setForm({ ...form, bounty: Number(e.target.value) })}
              className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {error && <p className="text-red-400 text-sm" data-testid="form-error">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2 rounded-md font-medium transition-colors"
        >
          {loading ? "Creating…" : session ? "Create Issue & Post to GitHub" : "Create Issue"}
        </button>
      </form>
    </div>
  );
}
