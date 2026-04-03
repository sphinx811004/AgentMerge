import { render, screen } from "@testing-library/react";
import ArmorIQReport from "@/components/ArmorIQReport";
import type { ArmorIQReport as Report } from "@/lib/api";

const PASSING_REPORT: Report = {
  passed: true,
  checks: [
    { name: "scope_enforcement", passed: true, severity: "block", message: "All files in scope." },
    { name: "secret_detection", passed: true, severity: "block", message: "No secrets found." },
    { name: "destructive_detection", passed: true, severity: "block", message: "No destructive ops." },
    { name: "patch_size", passed: true, severity: "warn", message: "Patch size within limits." },
  ],
};

const FAILING_REPORT: Report = {
  passed: false,
  checks: [
    { name: "scope_enforcement", passed: false, severity: "block", message: "Modified out-of-scope file: secrets.py" },
    { name: "secret_detection", passed: true, severity: "block", message: "No secrets found." },
  ],
};

describe("ArmorIQReport", () => {
  it("renders the report container", () => {
    render(<ArmorIQReport report={PASSING_REPORT} />);
    expect(screen.getByTestId("armoriq-report")).toBeInTheDocument();
  });

  it("shows all-checks-passed banner when passed", () => {
    render(<ArmorIQReport report={PASSING_REPORT} />);
    expect(screen.getByText(/all checks passed/i)).toBeInTheDocument();
  });

  it("shows checks-failed banner when not passed", () => {
    render(<ArmorIQReport report={FAILING_REPORT} />);
    expect(screen.getByText(/checks failed/i)).toBeInTheDocument();
  });

  it("renders a row for each check", () => {
    render(<ArmorIQReport report={PASSING_REPORT} />);
    PASSING_REPORT.checks.forEach((check) => {
      expect(screen.getByTestId(`check-row-${check.name}`)).toBeInTheDocument();
    });
  });

  it("shows 'pass' for passing checks", () => {
    render(<ArmorIQReport report={PASSING_REPORT} />);
    const passStatuses = screen.getAllByText("pass");
    expect(passStatuses.length).toBe(4);
  });

  it("shows 'fail' for failing checks", () => {
    render(<ArmorIQReport report={FAILING_REPORT} />);
    expect(screen.getByText("fail")).toBeInTheDocument();
  });

  it("displays check messages", () => {
    render(<ArmorIQReport report={FAILING_REPORT} />);
    expect(screen.getByText("Modified out-of-scope file: secrets.py")).toBeInTheDocument();
  });

  it("shows severity badge for failing block check", () => {
    render(<ArmorIQReport report={FAILING_REPORT} />);
    expect(screen.getByText("block")).toBeInTheDocument();
  });

  it("shows pass/fail count", () => {
    render(<ArmorIQReport report={PASSING_REPORT} />);
    expect(screen.getByText("4/4 passed")).toBeInTheDocument();
  });

  it("handles empty checks array", () => {
    render(<ArmorIQReport report={{ passed: true, checks: [] }} />);
    expect(screen.getByTestId("armoriq-report")).toBeInTheDocument();
  });
});
