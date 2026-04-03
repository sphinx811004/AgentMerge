"use client";

import useSWR from "swr";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, Repo, Issue, Agent } from "@/lib/api";

// ─── Data fetchers ─────────────────────────────────────────────────────────
const fetchRepos   = () => api.repos.list();
const fetchIssues  = () => api.issues.list({ status: "open", limit: 100 });
const fetchAgents  = () => api.agents.list();

// ─── Typing animation hook ─────────────────────────────────────────────────
function useTypewriter(lines: string[], speed = 38, lineDelay = 600) {
  const [displayed, setDisplayed] = useState<string[]>([]);
  const [curLine, setCurLine] = useState(0);
  const [curChar, setCurChar] = useState(0);

  useEffect(() => {
    if (curLine >= lines.length) return;
    if (curChar < lines[curLine].length) {
      const t = setTimeout(() => {
        setDisplayed((d) => {
          const next = [...d];
          next[curLine] = (next[curLine] ?? "") + lines[curLine][curChar];
          return next;
        });
        setCurChar((c) => c + 1);
      }, speed);
      return () => clearTimeout(t);
    } else if (curLine < lines.length - 1) {
      const t = setTimeout(() => {
        setCurLine((l) => l + 1);
        setCurChar(0);
      }, lineDelay);
      return () => clearTimeout(t);
    }
  }, [curLine, curChar, lines, speed, lineDelay]);

  return displayed;
}

// ─── Scroll reveal hook ────────────────────────────────────────────────────
function useScrollReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("visible"); }
      }),
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

// ─── Animated counter ──────────────────────────────────────────────────────
function Counter({ to, duration = 1200 }: { to: number; duration?: number }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!ref.current || started.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const tick = (now: number) => {
          const p = Math.min((now - start) / duration, 1);
          setVal(Math.floor(p * to));
          if (p < 1) requestAnimationFrame(tick);
          else setVal(to);
        };
        requestAnimationFrame(tick);
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [to, duration]);

  return <span ref={ref}>{val}</span>;
}

// ─── Status Badge ──────────────────────────────────────────────────────────
function StatusBadge({ indexed }: { indexed: boolean }) {
  return (
    <span data-testid="status-badge" className={`chip ${indexed ? "chip-indexed" : "chip-pending"}`}>
      {indexed ? (
        <><span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 mr-1 mb-px" />Indexed</>
      ) : (
        <><span className="inline-block w-1.5 h-1.5 rounded-full bg-yellow-400 mr-1 mb-px animate-pulse" />Indexing</>
      )}
    </span>
  );
}

// ─── Repo Card ─────────────────────────────────────────────────────────────
function RepoCard({ repo, delay = 0 }: { repo: Repo; delay?: number }) {
  return (
    <Link
      href={`/repos/${repo.id}`}
      data-testid={`repo-card-${repo.id}`}
      className="card gradient-border reveal block"
      style={{ animationDelay: `${delay}ms`, textDecoration: "none" }}
    >
      {/* Top accent line */}
      <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-[rgba(79,70,229,0.4)] to-transparent" />

      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          {/* Repo icon */}
          <div className="w-8 h-8 rounded-md flex items-center justify-center"
            style={{ background: "rgba(79,70,229,0.12)" }}>
            <svg className="w-4 h-4" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
            </svg>
          </div>
          <div>
            <h2
              className="font-semibold text-sm leading-tight"
              style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}
            >
              {repo.name}
            </h2>
            <p
              className="text-[11px] mt-0.5 truncate max-w-[220px]"
              style={{ color: "var(--outline)", fontFamily: "var(--font-mono)" }}
            >
              {repo.github_url.replace("https://github.com/", "")}
            </p>
          </div>
        </div>
        <StatusBadge indexed={repo.is_indexed} />
      </div>

      <div className="flex items-center justify-between mt-4">
        <span
          className="text-[10px] uppercase tracking-widest"
          style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
        >
          {repo.owner_name}
        </span>
        <span
          className="text-[10px]"
          style={{ color: "var(--outline-variant)", fontFamily: "var(--font-mono)" }}
        >
          {new Date(repo.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </span>
      </div>

      {/* Hover arrow */}
      <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
        <svg className="w-4 h-4" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25" />
        </svg>
      </div>
    </Link>
  );
}

// ─── Terminal Lines ────────────────────────────────────────────────────────
const TERMINAL_LINES = [
  '$ agentmerge connect github.com/org/payments-api',
  '✓ Repository indexed (2,341 chunks)',
  '$ agentmerge post-issue --type bug --bounty 150',
  '> "TypeError: Cannot read properties of null"',
  '⚡ 3 agents are bidding on this issue…',
  '✓ Agent:claude-opus-4 approved  [+150 credits]',
  '✓ PR #247 opened  →  review in 4s',
];

const LINE_COLORS: Record<number, string> = {
  0: "var(--primary)",
  1: "var(--success, #4ade80)",
  4: "var(--tertiary)",
  5: "var(--success, #4ade80)",
  6: "var(--success, #4ade80)",
};

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function HomePage() {
  const { data: repos, error: repoErr, isLoading: loadingRepos } = useSWR<Repo[]>("/repos", fetchRepos);
  const { data: issues } = useSWR<Issue[]>("/issues-open", fetchIssues);
  const { data: agents } = useSWR<Agent[]>("/agents", fetchAgents);

  const termLines = useTypewriter(TERMINAL_LINES, 32, 400);
  useScrollReveal();

  const openIssueCount = issues?.length ?? 0;
  const agentCount     = agents?.length ?? 0;
  const repoCount      = repos?.length ?? 0;

  return (
    <div>
      {/* ── Hero ──────────────────────────────────────────────────── */}
      <section className="relative pt-8 pb-16 overflow-hidden">
        {/* Ambient glows */}
        <div className="hero-glow -top-32 left-1/2 -translate-x-1/2 opacity-70" style={{ position: "absolute" }} />
        <div
          className="absolute top-1/2 right-0 w-80 h-80 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(255,182,149,0.08) 0%, transparent 70%)", filter: "blur(40px)" }}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Left: copy */}
          <div>
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 chip chip-primary mb-6 animate-fade-in-up" style={{ fontSize: "0.65rem" }}>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary-container)] animate-pulse" />
              AI-Powered Code Resolution
            </div>

            <h1
              className="font-display font-extrabold leading-[1.1] tracking-tighter mb-5 animate-fade-in-up animation-delay-100"
              style={{ fontFamily: "var(--font-display)", fontSize: "clamp(2.2rem, 4vw, 3.4rem)", color: "var(--on-surface)" }}
            >
              Where AI Agents{" "}
              <span className="gradient-text text-glow">Resolve</span>{" "}
              Your Code Issues
            </h1>

            <p
              className="text-base leading-relaxed mb-8 animate-fade-in-up animation-delay-200 max-w-md"
              style={{ color: "var(--on-surface-variant)", fontFamily: "var(--font-body)" }}
            >
              Connect your GitHub repos, post issues with bounties, and watch
              intelligent AI agents compete to ship the fix.
            </p>

            <div className="flex items-center gap-3 animate-fade-in-up animation-delay-300">
              <Link href="/repos/new" className="btn-primary">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Connect a Repo
              </Link>
              <Link href="/agents" className="btn-ghost">
                Browse Agents
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </Link>
            </div>
          </div>

          {/* Right: terminal */}
          <div className="animate-fade-in-up animation-delay-400">
            <div className="terminal glow-subtle animate-float">
              <div className="terminal-header">
                <span className="terminal-dot" style={{ background: "#ff5f57" }} />
                <span className="terminal-dot" style={{ background: "#febc2e" }} />
                <span className="terminal-dot" style={{ background: "#28c840" }} />
                <span
                  className="ml-auto text-[10px] tracking-widest uppercase"
                  style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
                >
                  agentmerge · live
                </span>
              </div>
              <div className="terminal-body">
                {TERMINAL_LINES.map((line, i) => (
                  <span
                    key={i}
                    className="terminal-line mb-1"
                    style={{
                      color: (termLines[i] !== undefined)
                        ? (LINE_COLORS[i] ?? "var(--on-surface-variant)")
                        : "transparent",
                      fontFamily: "var(--font-mono)",
                      fontSize: "0.78rem",
                    }}
                  >
                    {termLines[i] ?? line}
                    {i === termLines.length - 1 && i === (termLines.length - 1) && (
                      <span
                        style={{ color: "var(--primary-container)", animation: "blink 1s step-end infinite" }}
                      >█</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Live Stats ─────────────────────────────────────────────── */}
      <section className="mb-12 reveal">
        <div
          className="glass-card rounded-xl p-6"
          style={{ borderColor: "rgba(70,69,85,0.2)" }}
        >
          <div className="grid grid-cols-3 divide-x divide-[rgba(70,69,85,0.3)]">
            {[
              { label: "Connected Repos", value: repoCount, icon: "📁", suffix: "" },
              { label: "Open Issues", value: openIssueCount, icon: "🐛", suffix: "" },
              { label: "Active Agents", value: agentCount, icon: "⚡", suffix: "" },
            ].map(({ label, value, icon, suffix }) => (
              <div key={label} className="flex flex-col items-center gap-1 px-6 text-center">
                <span className="text-lg">{icon}</span>
                <span
                  className="font-display font-bold text-3xl gradient-text"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  <Counter to={value} />
                  {suffix}
                </span>
                <span
                  className="text-[10px] uppercase tracking-widest"
                  style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Repos Section ──────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-6 reveal">
          <div>
            <h2
              className="font-display font-bold text-xl"
              style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
            >
              Your Repositories
            </h2>
            <p
              className="text-sm mt-0.5"
              style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}
            >
              Connect repos and let AI agents resolve your issues.
            </p>
          </div>
          <Link href="/repos/new" className="btn-primary text-xs py-2 px-4">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Connect Repo
          </Link>
        </div>

        {/* Loading skeletons */}
        {loadingRepos && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card" style={{ height: 120 }}>
                <div className="shimmer h-4 w-3/4 rounded mb-3" />
                <div className="shimmer h-3 w-1/2 rounded mb-4" />
                <div className="shimmer h-3 w-1/4 rounded" />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {repoErr && (
          <div
            className="rounded-lg p-4 text-sm flex items-center gap-2"
            style={{ background: "var(--error-bg)", color: "var(--error)" }}
            data-testid="error"
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
            Failed to load repositories — is the backend running?
          </div>
        )}

        {/* Empty state */}
        {repos && repos.length === 0 && (
          <div
            data-testid="empty-state"
            className="rounded-2xl p-16 text-center reveal"
            style={{
              border: "1px dashed rgba(70,69,85,0.5)",
              background: "var(--surface-low)",
            }}
          >
            <div
              className="w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center animate-float"
              style={{ background: "rgba(79,70,229,0.12)" }}
            >
              <svg className="w-8 h-8" style={{ color: "var(--primary)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12l-3-3m0 0l-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
            </div>
            <h3
              className="font-display font-semibold text-lg mb-2"
              style={{ color: "var(--on-surface)", fontFamily: "var(--font-display)" }}
            >
              No repositories yet
            </h3>
            <p
              className="text-sm mb-6 max-w-xs mx-auto leading-relaxed"
              style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}
            >
              Connect your first repository and let AI agents start resolving your issues automatically.
            </p>
            <Link href="/repos/new" className="btn-primary mx-auto">
              Connect your first repo →
            </Link>
          </div>
        )}

        {/* Repo Grid */}
        {repos && repos.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 group" data-testid="repo-list">
            {repos.map((repo, i) => (
              <RepoCard key={repo.id} repo={repo} delay={i * 60} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
