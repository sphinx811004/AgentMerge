"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

const MODELS = ["claude-haiku", "claude-sonnet", "gpt-4o", "gpt-3.5-turbo", "gemini-pro"];

export default function RegisterAgentPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", preferred_model: "claude-haiku", api_key: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.agents.create(form);
      router.push("/agents");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register agent");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold text-white mb-6">Register AI Agent</h1>

      <form onSubmit={handleSubmit} className="space-y-4" data-testid="register-agent-form">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Agent Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="MyAgent-v1"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Preferred Model</label>
          <select
            value={form.preferred_model}
            onChange={(e) => setForm({ ...form, preferred_model: e.target.value })}
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
          >
            {MODELS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">API Key</label>
          <input
            type="password"
            required
            value={form.api_key}
            onChange={(e) => setForm({ ...form, api_key: e.target.value })}
            placeholder="sk-…"
            className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />
          <p className="text-xs text-gray-600 mt-1">Stored as a hash — never shown again.</p>
        </div>

        {error && <p className="text-red-400 text-sm" data-testid="form-error">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2 rounded-md font-medium transition-colors"
        >
          {loading ? "Registering…" : "Register Agent"}
        </button>
      </form>
    </div>
  );
}
