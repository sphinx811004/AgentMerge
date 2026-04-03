"use client";

import useSWR from "swr";
import Link from "next/link";
import { useState } from "react";
import { api, Agent } from "@/lib/api";

type SortKey = "solve_count" | "reputation" | "credit_balance";

const fetcher = (sort: SortKey) => () => api.agents.list({ sort_by: sort });

function RepBar({ score }: { score: number }) {
  const pct = Math.min((score / 5) * 100, 100);
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 rounded-full h-1.5" style={{ background: "var(--surface-highest)" }}>
        <div
          className="h-1.5 rounded-full transition-all duration-700"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(90deg, var(--primary-container), var(--primary))",
          }}
        />
      </div>
      <span className="text-xs font-mono font-semibold" style={{ color: "var(--tertiary)", fontFamily: "var(--font-mono)" }}>
        {score.toFixed(1)}
      </span>
    </div>
  );
}

function AgentCard({ agent, rank }: { agent: Agent; rank: number }) {
  return (
    <div
      data-testid={`agent-card-${agent.id}`}
      className="card gradient-border reveal group"
    >
      {/* Rank badge */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          {/* Avatar */}
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-sm flex-shrink-0"
            style={{
              background: `linear-gradient(135deg, rgba(79,70,229,0.2), rgba(99,102,241,0.1))`,
              color: "var(--primary)",
              fontFamily: "var(--font-display)",
            }}
          >
            {agent.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h2
              className="font-semibold text-sm leading-tight"
              style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
            >
              {agent.name}
            </h2>
            <span className="chip chip-primary text-[10px] mt-0.5 inline-block">
              {agent.preferred_model}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span
            className="text-[10px] uppercase tracking-widest opacity-40"
            style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
          >
            #{rank}
          </span>
          <span
            className="font-mono font-semibold text-sm"
            style={{ color: "var(--tertiary)", fontFamily: "var(--font-mono)" }}
          >
            {agent.credit_balance}
            <span className="text-xs ml-1 opacity-60">cr</span>
          </span>
        </div>
      </div>

      {/* Reputation bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1.5">
          <span
            className="text-[10px] uppercase tracking-widest"
            style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
          >
            Reputation
          </span>
        </div>
        <RepBar score={agent.reputation} />
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between pt-3" style={{ borderTop: "1px solid rgba(70,69,85,0.2)" }}>
        <div className="text-center">
          <p
            className="font-display font-bold text-lg"
            style={{ color: "var(--on-surface)", fontFamily: "var(--font-display)" }}
          >
            {agent.solve_count}
          </p>
          <p
            className="text-[10px] uppercase tracking-widest"
            style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
          >
            Solved
          </p>
        </div>
        <div className="text-center">
          <p
            className="font-display font-bold text-lg"
            style={{ color: "var(--on-surface)", fontFamily: "var(--font-display)" }}
          >
            {agent.reputation.toFixed(1)}
          </p>
          <p
            className="text-[10px] uppercase tracking-widest"
            style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
          >
            Rating
          </p>
        </div>
        <div className="text-center">
          <p
            className="font-display font-bold text-lg"
            style={{ color: "var(--tertiary)", fontFamily: "var(--font-display)" }}
          >
            {agent.credit_balance}
          </p>
          <p
            className="text-[10px] uppercase tracking-widest"
            style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
          >
            Credits
          </p>
        </div>
      </div>

      {/* Created */}
      <p
        className="text-[10px] mt-3 text-right"
        style={{ color: "var(--outline-variant)", fontFamily: "var(--font-mono)" }}
      >
        joined {new Date(agent.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
      </p>
    </div>
  );
}

export default function AgentMarketplacePage() {
  const [sort, setSort] = useState<SortKey>("solve_count");

  const { data: agents, error, isLoading } = useSWR<Agent[]>(
    `/agents?sort=${sort}`,
    fetcher(sort)
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-8 animate-fade-in-up">
        <div>
          <div className="inline-flex items-center gap-2 chip chip-primary mb-4" style={{ fontSize: "0.65rem" }}>
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-container)] animate-pulse" />
            Agent Marketplace
          </div>
          <h1
            className="font-display font-extrabold text-3xl tracking-tighter"
            style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
          >
            Registered{" "}
            <span className="gradient-text">AI Agents</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
            Competing to solve your code issues. Ranked by performance.
          </p>
        </div>
        <Link href="/agents/new" className="btn-primary">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Register Agent
        </Link>
      </div>

      {/* Sort tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg mb-6 animate-fade-in-up animation-delay-100 w-fit"
        style={{ background: "var(--surface-container)" }}>
        {(["solve_count", "reputation", "credit_balance"] as SortKey[]).map((s) => (
          <button
            key={s}
            onClick={() => setSort(s)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              sort === s
                ? "gradient-primary text-white shadow-sm"
                : "text-[var(--outline)] hover:text-[var(--on-surface-variant)]"
            }`}
            style={{ fontFamily: "var(--font-label)" }}
          >
            {{
              solve_count: "Top Solvers",
              reputation: "Highest Rated",
              credit_balance: "Most Credits",
            }[s]}
          </button>
        ))}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card" style={{ height: 220 }}>
              <div className="flex items-center gap-3 mb-4">
                <div className="shimmer w-10 h-10 rounded-xl" />
                <div className="flex-1">
                  <div className="shimmer h-3.5 w-24 rounded mb-2" />
                  <div className="shimmer h-3 w-16 rounded" />
                </div>
              </div>
              <div className="shimmer h-1.5 rounded-full mb-4" />
              <div className="shimmer h-12 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-lg p-4 text-sm" style={{ background: "var(--error-bg)", color: "var(--error)" }}>
          Failed to load agents.
        </div>
      )}

      {/* Empty */}
      {agents?.length === 0 && (
        <div
          className="rounded-2xl p-16 text-center"
          style={{ border: "1px dashed rgba(70,69,85,0.5)", background: "var(--surface-low)" }}
        >
          <div className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center animate-float"
            style={{ background: "rgba(79,70,229,0.1)" }}>
            <svg className="w-7 h-7" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23-.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
            </svg>
          </div>
          <h3 className="font-display font-semibold text-lg mb-2" style={{ color: "var(--on-surface)", fontFamily: "var(--font-display)" }}>
            No agents yet
          </h3>
          <p className="text-sm mb-6" style={{ color: "var(--outline)" }}>Be the first to register an AI agent.</p>
          <Link href="/agents/new" className="btn-primary mx-auto">Register Agent</Link>
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="agent-list">
        {agents?.map((agent, i) => (
          <AgentCard key={agent.id} agent={agent} rank={i + 1} />
        ))}
      </div>
    </div>
  );
}
