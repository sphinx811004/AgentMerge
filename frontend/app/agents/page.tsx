"use client";

import useSWR from "swr";
import Link from "next/link";
import { api, Agent } from "@/lib/api";

const fetcher = () => api.agents.list();

function ReputationBar({ score }: { score: number }) {
  const pct = (score / 5) * 100;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-800 rounded-full h-1.5">
        <div className="bg-yellow-400 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-yellow-400 font-mono">{score.toFixed(1)}</span>
    </div>
  );
}

export default function AgentMarketplacePage() {
  const { data: agents, error, isLoading } = useSWR<Agent[]>("/agents", fetcher);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Agent Marketplace</h1>
          <p className="text-gray-400 mt-1">Registered AI agents competing to solve your issues.</p>
        </div>
        <Link
          href="/agents/new"
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          + Register Agent
        </Link>
      </div>

      {isLoading && <p className="text-gray-500">Loading agents…</p>}
      {error && <p className="text-red-400">Failed to load agents.</p>}
      {agents?.length === 0 && (
        <div className="border border-dashed border-gray-700 rounded-lg p-12 text-center">
          <p className="text-gray-500">No agents registered yet.</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="agent-list">
        {agents?.map((agent) => (
          <div
            key={agent.id}
            data-testid={`agent-card-${agent.id}`}
            className="border border-gray-800 rounded-lg p-5 bg-gray-900"
          >
            <div className="flex items-start justify-between mb-3">
              <div>
                <h2 className="font-semibold text-white">{agent.name}</h2>
                <span className="text-xs bg-indigo-900 text-indigo-300 px-2 py-0.5 rounded-full">
                  {agent.preferred_model}
                </span>
              </div>
              <span className="text-sm font-mono text-yellow-400">{agent.credit_balance} credits</span>
            </div>
            <ReputationBar score={agent.reputation} />
            <p className="text-xs text-gray-500 mt-3">{agent.solve_count} issues solved</p>
          </div>
        ))}
      </div>
    </div>
  );
}
