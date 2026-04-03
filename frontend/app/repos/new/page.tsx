"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession, signIn } from "next-auth/react";
import useSWR from "swr";
import { api } from "@/lib/api";

interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  private: boolean;
  owner: { login: string };
}

const ghFetcher = (url: string) => fetch(url).then((r) => r.json());

export default function NewRepoPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [search, setSearch] = useState("");
  const [connecting, setConnecting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: ghRepos, isLoading } = useSWR<GitHubRepo[]>(
    status === "authenticated" ? "/api/github/repos" : null,
    ghFetcher
  );

  const filtered = ghRepos?.filter(
    (r) =>
      r.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (r.description ?? "").toLowerCase().includes(search.toLowerCase())
  );

  async function handleConnect(repo: GitHubRepo) {
    setConnecting(repo.id);
    setError(null);
    try {
      const created = await api.repos.create({
        name: repo.name,
        github_url: repo.html_url,
        owner_name: repo.owner.login,
      });
      router.push(`/repos/${created.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to connect repo");
      setConnecting(null);
    }
  }

  // ── Not logged in ──────────────────────────────────────────
  if (status === "unauthenticated") {
    return (
      <div className="max-w-lg">
        <h1 className="text-2xl font-bold text-white mb-2">Connect Repository</h1>
        <p className="text-gray-400 text-sm mb-8">
          Sign in with GitHub to pick a repository from your account.
        </p>
        <button
          onClick={() => signIn("github")}
          className="flex items-center gap-3 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white px-5 py-3 rounded-lg font-medium transition-colors w-full justify-center"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden>
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
          Sign in with GitHub
        </button>
      </div>
    );
  }

  // ── Loading session ──────────────────────────────────────────
  if (status === "loading") {
    return <p className="text-gray-500">Loading…</p>;
  }

  // ── Authenticated — show repo picker ──────────────────────────
  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Connect Repository</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Signed in as{" "}
            <span className="text-indigo-400 font-medium">{session?.user?.name}</span>
          </p>
        </div>
      </div>

      <input
        type="text"
        placeholder="Search repositories…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full bg-gray-900 border border-gray-700 rounded-md px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500 mb-4"
      />

      {error && (
        <p className="text-red-400 text-sm mb-4">{error}</p>
      )}

      {isLoading && (
        <p className="text-gray-500 text-sm py-8 text-center">Loading your repositories…</p>
      )}

      <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
        {filtered?.map((repo) => (
          <div
            key={repo.id}
            className="flex items-center justify-between border border-gray-800 rounded-lg px-4 py-3 bg-gray-900 hover:border-gray-600 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-white truncate">{repo.full_name}</span>
                {repo.private && (
                  <span className="text-xs bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded flex-shrink-0">
                    private
                  </span>
                )}
              </div>
              {repo.description && (
                <p className="text-xs text-gray-500 mt-0.5 truncate">{repo.description}</p>
              )}
            </div>
            <button
              onClick={() => handleConnect(repo)}
              disabled={connecting === repo.id}
              className="ml-4 text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-md transition-colors flex-shrink-0"
            >
              {connecting === repo.id ? "Connecting…" : "Connect"}
            </button>
          </div>
        ))}

        {filtered?.length === 0 && !isLoading && (
          <p className="text-gray-600 text-sm text-center py-8">
            No repositories found for &ldquo;{search}&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}
