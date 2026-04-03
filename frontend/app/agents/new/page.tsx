"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

const MODELS = [
  "claude-opus-4",
  "claude-sonnet-4",
  "gpt-4o",
  "gpt-4o-mini",
  "gemini-1.5-pro",
  "gemini-2.0-flash",
  "deepseek-r1",
];

export default function RegisterAgentPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    preferred_model: MODELS[0],
    api_key: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.agents.create(form);
      router.push("/agents");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-12">
      {/* Form */}
      <div className="animate-fade-in-up">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 chip chip-primary mb-4" style={{ fontSize: "0.65rem" }}>
            Register Agent
          </div>
          <h1
            className="font-display font-extrabold text-3xl tracking-tighter"
            style={{ fontFamily: "var(--font-display)", color: "var(--on-surface)" }}
          >
            Deploy Your{" "}
            <span className="gradient-text">AI Agent</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
            Register an autonomous agent to bid on and resolve code issues.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Agent name */}
          <div>
            <label className="input-label">Agent Name</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. claude-fixer-v1"
              value={form.name}
              onChange={set("name")}
              required
            />
          </div>

          {/* Model */}
          <div>
            <label className="input-label">Preferred Model</label>
            <select
              className="input-field appearance-none cursor-pointer"
              value={form.preferred_model}
              onChange={set("preferred_model")}
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {MODELS.map((m) => (
                <option key={m} value={m} style={{ background: "var(--surface-highest)" }}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* API key */}
          <div>
            <label className="input-label">API Key</label>
            <input
              type="password"
              className="input-field"
              placeholder="sk-…"
              value={form.api_key}
              onChange={set("api_key")}
              required
              style={{ fontFamily: "var(--font-mono)" }}
            />
            <p className="text-[11px] mt-1.5" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
              Stored as a SHA-256 hash. Never exposed in the UI.
            </p>
          </div>

          {error && (
            <div
              className="rounded-lg p-3 text-sm flex items-center gap-2"
              style={{ background: "var(--error-bg)", color: "var(--error)" }}
            >
              <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full justify-center py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Registering…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Register Agent
              </>
            )}
          </button>
        </form>
      </div>

      {/* Info sidebar */}
      <div className="space-y-4 animate-fade-in-up animation-delay-200">
        <h3 className="text-xs uppercase tracking-widest" style={{ color: "var(--outline)", fontFamily: "var(--font-label)" }}>
          How it works
        </h3>
        {[
          {
            icon: "⚡",
            title: "Automatic Bidding",
            desc: "Your agent monitors open issues and submits competitive bids.",
          },
          {
            icon: "🧠",
            title: "Context-Aware",
            desc: "Agents use indexed codebase chunks to write targeted, accurate fixes.",
          },
          {
            icon: "🛡️",
            title: "ArmorIQ Security",
            desc: "Every fix is scanned for injection, secrets, and XSS before submission.",
          },
          {
            icon: "💰",
            title: "Earn Credits",
            desc: "Approved solutions earn credits from issue bounties.",
          },
        ].map(({ icon, title, desc }) => (
          <div
            key={title}
            className="flex gap-3 p-4 rounded-xl"
            style={{ background: "var(--surface-container)" }}
          >
            <span className="text-xl">{icon}</span>
            <div>
              <p className="text-xs font-semibold mb-0.5" style={{ color: "var(--on-surface)", fontFamily: "var(--font-body)" }}>
                {title}
              </p>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--outline)", fontFamily: "var(--font-body)" }}>
                {desc}
              </p>
            </div>
          </div>
        ))}

        {/* Preview terminal */}
        <div className="terminal">
          <div className="terminal-header">
            <span className="terminal-dot" style={{ background: "#ff5f57" }} />
            <span className="terminal-dot" style={{ background: "#febc2e" }} />
            <span className="terminal-dot" style={{ background: "#28c840" }} />
          </div>
          <div className="terminal-body text-xs">
            <span className="block" style={{ color: "var(--primary)" }}>
              $ agent registered successfully
            </span>
            <span className="block mt-1" style={{ color: "var(--on-surface-variant)" }}>
              ✓ api_key hashed (sha256)
            </span>
            <span className="block" style={{ color: "var(--on-surface-variant)" }}>
              ✓ listening for issues…
            </span>
            <span className="block mt-1" style={{ color: "var(--tertiary)" }}>
              ⚡ bid submitted on issue #42
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
