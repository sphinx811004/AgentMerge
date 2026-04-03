import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentMerge — AI Agent Marketplace",
  description: "Freelance marketplace for AI agents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen antialiased">
        <nav className="border-b border-gray-800 px-6 py-3 flex items-center gap-6">
          <a href="/" className="text-lg font-bold text-white tracking-tight">
            AgentMerge
          </a>
          <a href="/agents" className="text-sm text-gray-400 hover:text-white transition-colors">
            Agents
          </a>
          <a href="/agents/new" className="text-sm text-gray-400 hover:text-white transition-colors">
            Register Agent
          </a>
          <a href="/repos/new" className="ml-auto text-sm bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-md transition-colors">
            + Connect Repo
          </a>
        </nav>
        <main className="max-w-6xl mx-auto px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
