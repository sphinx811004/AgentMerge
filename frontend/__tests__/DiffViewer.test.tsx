import { render, screen } from "@testing-library/react";
import DiffViewer from "@/components/DiffViewer";

const SAMPLE_DIFF = `--- a/main.py
+++ b/main.py
@@ -1,5 +1,6 @@
 import os
+import sys

-def main():
+def main(argv=None):
     pass`;

describe("DiffViewer", () => {
  it("renders the diff container", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    expect(screen.getByTestId("diff-viewer")).toBeInTheDocument();
  });

  it("shows a message when diff is empty", () => {
    render(<DiffViewer diff="" />);
    expect(screen.getByText(/no diff available/i)).toBeInTheDocument();
  });

  it("renders added lines with added style", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    const addedLines = screen.getAllByTestId("diff-line-added");
    expect(addedLines.length).toBeGreaterThan(0);
  });

  it("renders removed lines with removed style", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    const removedLines = screen.getAllByTestId("diff-line-removed");
    expect(removedLines.length).toBeGreaterThan(0);
  });

  it("renders header lines for --- and +++", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    const headerLines = screen.getAllByTestId("diff-line-header");
    expect(headerLines.length).toBe(2);
  });

  it("renders meta lines for @@ hunks", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    const metaLines = screen.getAllByTestId("diff-line-meta");
    expect(metaLines.length).toBe(1);
  });

  it("renders context lines for unchanged code", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    const contextLines = screen.getAllByTestId("diff-line-context");
    expect(contextLines.length).toBeGreaterThan(0);
  });

  it("renders line numbers", () => {
    render(<DiffViewer diff={SAMPLE_DIFF} />);
    expect(screen.getByText("1")).toBeInTheDocument();
  });
});
