"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import Image from "next/image";
import { useState, useEffect } from "react";

const NAV_LINKS = [
  { href: "/", label: "Repos" },
  { href: "/agents", label: "Agents" },
  { href: "/agents/new", label: "Register Agent" },
];

export default function NavBar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={`
        sticky top-0 z-50 px-6 py-3 flex items-center gap-6
        transition-all duration-300
        ${scrolled
          ? "glass border-b border-[rgba(70,69,85,0.3)] shadow-[0_8px_32px_rgba(11,13,28,0.4)]"
          : "border-b border-transparent bg-transparent"
        }
      `}
    >
      {/* Logo */}
      <Link
        href="/"
        className="flex items-center gap-2.5 mr-4 group"
      >
        {/* Animated hexagon icon */}
        <div className="relative w-7 h-7 flex items-center justify-center">
          <div className="absolute inset-0 gradient-primary rounded-md opacity-90 group-hover:opacity-100 transition-all duration-300 group-hover:shadow-[0_0_16px_rgba(79,70,229,0.6)]" />
          <svg viewBox="0 0 24 24" className="w-4 h-4 relative z-10 text-white fill-white">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <span
          className="font-display font-bold text-base tracking-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          <span className="gradient-text">Agent</span>
          <span style={{ color: "var(--on-surface)" }}>Merge</span>
        </span>
      </Link>

      {/* Nav links */}
      <div className="flex items-center gap-1">
        {NAV_LINKS.map(({ href, label }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`
                relative px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200
                ${isActive
                  ? "text-[var(--on-surface)]"
                  : "text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[var(--surface-high)]"
                }
              `}
              style={{ fontFamily: "var(--font-body)" }}
            >
              {label}
              {isActive && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-gradient-to-r from-[#4f46e5] to-[#818cf8] rounded-full" />
              )}
            </Link>
          );
        })}
      </div>

      {/* Right side */}
      <div className="ml-auto flex items-center gap-3">
        {status === "loading" && (
          <span className="text-xs font-label text-[var(--outline)] shimmer w-20 h-4 rounded" />
        )}

        {status === "authenticated" && session ? (
          <>
            <Link href="/repos/new" className="btn-primary text-xs py-2 px-4">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Connect Repo
            </Link>

            <div className="flex items-center gap-2 glass-card rounded-full px-3 py-1.5">
              {session.user?.image && (
                <Image
                  src={session.user.image}
                  alt={session.user.name ?? "user"}
                  width={20}
                  height={20}
                  className="rounded-full ring-1 ring-[var(--primary-container)] ring-offset-1 ring-offset-[var(--surface)]"
                />
              )}
              <span
                className="text-xs font-medium"
                style={{ color: "var(--on-surface-variant)", fontFamily: "var(--font-body)" }}
              >
                {session.user?.name?.split(" ")[0]}
              </span>
              <button
                onClick={() => signOut()}
                className="text-[10px] uppercase tracking-widest text-[var(--outline)] hover:text-[var(--on-surface-variant)] transition-colors ml-1"
                style={{ fontFamily: "var(--font-label)" }}
              >
                out
              </button>
            </div>
          </>
        ) : status === "unauthenticated" ? (
          <button
            onClick={() => signIn("github")}
            className="btn-ghost text-xs py-2 px-4 flex items-center gap-2"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden>
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
            Sign in with GitHub
          </button>
        ) : null}
      </div>
    </nav>
  );
}
