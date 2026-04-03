"use client";

import { ArmorIQReport as Report } from "@/lib/api";

interface Props {
  report: Report;
}

const CHECK_ICONS: Record<string, string> = {
  scope_enforcement: "🎯",
  secret_detection: "🔑",
  destructive_detection: "💥",
  patch_size: "📏",
};

export default function ArmorIQReport({ report }: Props) {
  const overallBg = report.passed ? "bg-green-950 border-green-800" : "bg-red-950 border-red-800";
  const overallText = report.passed ? "text-green-300" : "text-red-300";

  return (
    <div
      data-testid="armoriq-report"
      className={`border rounded-lg overflow-hidden ${overallBg}`}
    >
      {/* Overall banner */}
      <div className={`px-4 py-3 flex items-center justify-between border-b ${overallBg}`}>
        <div className="flex items-center gap-2">
          <span className="text-base">{report.passed ? "✅" : "❌"}</span>
          <span className={`font-semibold text-sm ${overallText}`}>
            ArmorIQ — {report.passed ? "All checks passed" : "Checks failed"}
          </span>
        </div>
        <span className={`text-xs font-mono ${overallText}`}>
          {report.checks?.filter((c) => c.passed).length ?? 0}/{report.checks?.length ?? 0} passed
        </span>
      </div>

      {/* Individual checks */}
      {report.checks && report.checks.length > 0 && (
        <div className="divide-y divide-gray-800">
          {report.checks.map((check, i) => (
            <div
              key={i}
              data-testid={`check-row-${check.name}`}
              className="px-4 py-3 flex items-start gap-3 bg-gray-900"
            >
              <span className="text-sm mt-0.5">{check.passed ? "✓" : check.severity === "block" ? "✗" : "⚠"}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xs text-gray-500">{CHECK_ICONS[check.name] ?? "🔍"}</span>
                  <span className="text-sm font-medium text-gray-200">{check.name.replace(/_/g, " ")}</span>
                  {!check.passed && (
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded ${
                        check.severity === "block"
                          ? "bg-red-900 text-red-300"
                          : "bg-yellow-900 text-yellow-300"
                      }`}
                    >
                      {check.severity}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500">{check.message}</p>
              </div>
              <span
                data-testid={`check-status-${check.name}`}
                className={`text-xs font-medium shrink-0 ${check.passed ? "text-green-400" : "text-red-400"}`}
              >
                {check.passed ? "pass" : "fail"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
