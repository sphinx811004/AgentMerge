"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function NewRepoPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", github_url: "", owner_name: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const repo = await api.repos.create(form);
      router.push(`/repos/${repo.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create repo");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold text-white mb-6">Connect Repository</h1>

      <form onSubmit={handleSubmit} className="space-y-4" data-testid="new-repo-form">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Repository Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="my-awesome-project"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">GitHub URL</label>
          <input
            type="url"
            required
            value={form.github_url}
            onChange={(e) => setForm({ ...form, github_url: e.target.value })}
            placeholder="https://github.com/user/repo"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Owner Name</label>
          <input
            type="text"
            required
            value={form.owner_name}
            onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
            placeholder="github-username"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        {error && <p className="text-red-400 text-sm" data-testid="form-error">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2 rounded-md font-medium transition-colors"
        >
          {loading ? "Connecting…" : "Connect Repository"}
        </button>
      </form>
    </div>
  );
}
