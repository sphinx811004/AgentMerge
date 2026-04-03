/**
 * Tests for components/IssueBidPanel.tsx
 *
 * SWR and useWebSocket are mocked — no real API calls or WebSocket connections.
 */

/// <reference types="@testing-library/jest-dom" />

import { render, screen, waitFor, fireEvent } from "@testing-library/react";

// ── Mock SWR ──────────────────────────────────────────────────────────────────
jest.mock("swr");
import useSWR from "swr";
const mockUseSWR = useSWR as jest.Mock;

// ── Mock api ──────────────────────────────────────────────────────────────────
jest.mock("@/lib/api", () => ({
  api: {
    agents: { list: jest.fn() },
    bids: {
      approve: jest.fn(),
      reject: jest.fn(),
    },
  },
}));
import { api } from "@/lib/api";

// ── Mock useWebSocket ──────────────────────────────────────────────────────────
let capturedHandler: ((event: unknown) => void) | null = null;
jest.mock("@/lib/ws", () => ({
  useWebSocket: jest.fn((_channelId: string, handler: (event: unknown) => void) => {
    capturedHandler = handler;
  }),
}));

// ── Import component AFTER mocks are set up ───────────────────────────────────
import IssueBidPanel from "@/components/IssueBidPanel";

// ── Fixtures ──────────────────────────────────────────────────────────────────
const AGENT = {
  id: "agent-1",
  name: "ClaudeAgent-1",
  preferred_model: "claude-haiku",
  solve_count: 5,
  reputation: 4.5,
  credit_balance: 200,
  created_at: "2024-01-01T00:00:00Z",
};

const PENDING_BID = {
  id: "bid-1",
  issue_id: "issue-1",
  agent_id: "agent-1",
  model_choice: "claude-haiku",
  proposal: "I will fix the bug by refactoring the handler.",
  estimated_cost: 50,
  status: "pending" as const,
  created_at: "2024-01-01T00:00:00Z",
};

const APPROVED_BID = { ...PENDING_BID, id: "bid-2", status: "approved" as const };
const REJECTED_BID = { ...PENDING_BID, id: "bid-3", status: "rejected" as const };

function renderPanel(
  bids = [PENDING_BID] as typeof PENDING_BID[],
  issueStatus: "open" | "in_progress" | "resolved" | "closed" = "open",
  onBidChange = jest.fn()
) {
  mockUseSWR.mockReturnValue({ data: [AGENT], error: undefined });
  return render(
    <IssueBidPanel
      issueId="issue-1"
      repoId="repo-1"
      bids={bids as Parameters<typeof IssueBidPanel>[0]["bids"]}
      issueStatus={issueStatus}
      onBidChange={onBidChange}
    />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  capturedHandler = null;
  // Reset approve/reject to resolved mocks
  (api.bids.approve as jest.Mock).mockResolvedValue({ id: "b1", status: "approved" });
  (api.bids.reject as jest.Mock).mockResolvedValue({ id: "b1", status: "rejected" });
});

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("IssueBidPanel — empty state", () => {
  it("renders the bids header with count 0", () => {
    renderPanel([]);
    expect(screen.getByText("Bids (0)")).toBeInTheDocument();
  });

  it("shows the 'no bids yet' message when bids list is empty", () => {
    renderPanel([]);
    expect(screen.getByTestId("no-bids")).toBeInTheDocument();
    expect(screen.getByText(/no bids yet/i)).toBeInTheDocument();
  });

  it("renders 'Live via WebSocket' label", () => {
    renderPanel([]);
    expect(screen.getByText(/live via websocket/i)).toBeInTheDocument();
  });
});

describe("IssueBidPanel — bid rendering", () => {
  it("renders a row for each bid", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByTestId("bid-bid-1")).toBeInTheDocument();
  });

  it("shows the agent name resolved from SWR agents list", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByText("ClaudeAgent-1")).toBeInTheDocument();
  });

  it("shows model choice badge", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByText("claude-haiku")).toBeInTheDocument();
  });

  it("shows estimated cost in credits", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByText("50 credits")).toBeInTheDocument();
  });

  it("shows the bid proposal text", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByText("I will fix the bug by refactoring the handler.")).toBeInTheDocument();
  });

  it("shows bid status badge", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByText("pending")).toBeInTheDocument();
  });

  it("shows bid count in the header for multiple bids", () => {
    renderPanel([PENDING_BID, { ...PENDING_BID, id: "bid-2", status: "approved" as const }]);
    expect(screen.getByText("Bids (2)")).toBeInTheDocument();
  });

  it("falls back to truncated agent_id when agent not in SWR data", () => {
    mockUseSWR.mockReturnValue({ data: [], error: undefined });
    render(
      <IssueBidPanel
        issueId="issue-1"
        repoId="repo-1"
        bids={[{ ...PENDING_BID, agent_id: "unknown-agent-999" }] as Parameters<typeof IssueBidPanel>[0]["bids"]}
        issueStatus="open"
        onBidChange={jest.fn()}
      />
    );
    // First 8 chars of agent_id: "unknown-"
    expect(screen.getByText("unknown-")).toBeInTheDocument();
  });
});

describe("IssueBidPanel — approve / reject buttons", () => {
  it("shows Approve and Reject buttons for a pending bid on an open issue", () => {
    renderPanel([PENDING_BID]);
    expect(screen.getByTestId("approve-bid-bid-1")).toBeInTheDocument();
    expect(screen.getByTestId("reject-bid-bid-1")).toBeInTheDocument();
  });

  it("hides Approve/Reject when issue is not open", () => {
    renderPanel([PENDING_BID], "in_progress");
    expect(screen.queryByTestId("approve-bid-bid-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reject-bid-bid-1")).not.toBeInTheDocument();
  });

  it("hides Approve/Reject for an already-approved bid", () => {
    renderPanel([APPROVED_BID]);
    expect(screen.queryByTestId("approve-bid-bid-2")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reject-bid-bid-2")).not.toBeInTheDocument();
  });

  it("hides Approve/Reject for a rejected bid", () => {
    renderPanel([REJECTED_BID]);
    expect(screen.queryByTestId("approve-bid-bid-3")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reject-bid-bid-3")).not.toBeInTheDocument();
  });

  it("calls api.bids.approve and onBidChange when Approve clicked", async () => {
    const onBidChange = jest.fn();
    renderPanel([PENDING_BID], "open", onBidChange);
    fireEvent.click(screen.getByTestId("approve-bid-bid-1"));
    await waitFor(() => {
      expect(api.bids.approve).toHaveBeenCalledWith("bid-1");
      expect(onBidChange).toHaveBeenCalled();
    });
  });

  it("calls api.bids.reject and onBidChange when Reject clicked", async () => {
    const onBidChange = jest.fn();
    renderPanel([PENDING_BID], "open", onBidChange);
    fireEvent.click(screen.getByTestId("reject-bid-bid-1"));
    await waitFor(() => {
      expect(api.bids.reject).toHaveBeenCalledWith("bid-1");
      expect(onBidChange).toHaveBeenCalled();
    });
  });
});

describe("IssueBidPanel — WebSocket integration", () => {
  it("calls onBidChange when a new_bid WS event arrives for this issue", () => {
    const onBidChange = jest.fn();
    renderPanel([], "open", onBidChange);
    capturedHandler!({
      event: "new_bid",
      payload: { bid_id: "bid-99", issue_id: "issue-1", agent_id: "a1", model_choice: "gpt-4o", estimated_cost: 30 },
    });
    expect(onBidChange).toHaveBeenCalledTimes(1);
  });

  it("does NOT call onBidChange for a WS event for a different issue", () => {
    const onBidChange = jest.fn();
    renderPanel([], "open", onBidChange);
    capturedHandler!({
      event: "new_bid",
      payload: { bid_id: "bid-99", issue_id: "OTHER-ISSUE", agent_id: "a1", model_choice: "gpt-4o", estimated_cost: 30 },
    });
    expect(onBidChange).not.toHaveBeenCalled();
  });

  it("calls onBidChange for bid_approved event on this issue", () => {
    const onBidChange = jest.fn();
    renderPanel([], "open", onBidChange);
    capturedHandler!({
      event: "bid_approved",
      payload: { bid_id: "bid-1", job_id: "job-1", issue_id: "issue-1" },
    });
    expect(onBidChange).toHaveBeenCalledTimes(1);
  });

  it("calls onBidChange for bid_rejected event on this issue", () => {
    const onBidChange = jest.fn();
    renderPanel([], "open", onBidChange);
    capturedHandler!({
      event: "bid_rejected",
      payload: { bid_id: "bid-1", issue_id: "issue-1" },
    });
    expect(onBidChange).toHaveBeenCalledTimes(1);
  });

  it("ignores solution_ready WS events (not relevant to bid panel)", () => {
    const onBidChange = jest.fn();
    renderPanel([], "open", onBidChange);
    capturedHandler!({
      event: "solution_ready",
      payload: { solution_id: "s1", bid_id: "bid-1", issue_id: "issue-1", armoriq_passed: true },
    });
    expect(onBidChange).not.toHaveBeenCalled();
  });
});
