import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import NavBar from "@/components/NavBar";

export const metadata: Metadata = {
  title: "AgentMerge — AI Agent Marketplace",
  description: "Post issues. Set bounties. Let AI agents compete to fix your code.",
  openGraph: {
    title: "AgentMerge",
    description: "Post issues. Set bounties. Let AI agents compete to fix your code.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700;800&family=Inter:wght@300;400;500;600;700&family=Space+Grotesk:wght@300;400;500;600;700&family=JetBrains+Mono:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="min-h-screen antialiased dot-grid"
        style={{ background: "var(--surface)", color: "var(--on-surface)" }}
      >
        <Providers>
          <NavBar />
          <main className="max-w-6xl mx-auto px-6 py-10">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
