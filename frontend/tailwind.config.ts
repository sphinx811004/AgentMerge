import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#101221",
          lowest: "#0b0d1c",
          low: "#191a2a",
          container: "#1d1e2e",
          high: "#272939",
          highest: "#323444",
          bright: "#363849",
          variant: "#323444",
        },
        primary: {
          DEFAULT: "#c3c0ff",
          container: "#4f46e5",
          dim: "#c3c0ff",
          fixed: "#e2dfff",
        },
        "inverse-primary": "#4d44e3",
        "on-surface": "#e1e1f7",
        "on-surface-variant": "#c7c4d8",
        "on-primary": "#1d00a5",
        "on-primary-container": "#dad7ff",
        tertiary: "#ffb695",
        secondary: "#b7c8e1",
        "secondary-container": "#3a4a5f",
        outline: "#918fa1",
        "outline-variant": "#464555",
      },
      fontFamily: {
        display: ["Manrope", "sans-serif"],
        body: ["Inter", "sans-serif"],
        label: ["Space Grotesk", "sans-serif"],
        mono: ["JetBrains Mono", "Courier New", "monospace"],
      },
      letterSpacing: {
        tighter: "-0.02em",
      },
      animation: {
        "fade-in-up": "fadeInUp 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-in-left": "slideInLeft 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "float": "float 4s ease-in-out infinite",
        "pulse-glow": "pulseGlow 3s ease-in-out infinite",
        "shimmer": "shimmer 1.5s ease-in-out infinite",
      },
      keyframes: {
        fadeInUp: {
          from: { opacity: "0", transform: "translateY(24px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        slideInLeft: {
          from: { opacity: "0", transform: "translateX(-20px)" },
          to:   { opacity: "1", transform: "translateX(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        pulseGlow: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(79,70,229,0.3)" },
          "50%": { boxShadow: "0 0 40px rgba(79,70,229,0.6), 0 0 80px rgba(79,70,229,0.2)" },
        },
        shimmer: {
          from: { backgroundPosition: "-200% 0" },
          to:   { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
