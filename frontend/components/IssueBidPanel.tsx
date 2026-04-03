"use client";

import { useCallback, useState } from "react";
import useSWR from "swr";
import { api, Bid, IssueStatus, Agent } from "@/lib/api";
import { useWebSocket, WSEvent } from "@/lib/ws";

interface Props {
  issueId: string;
  repoId: string;
  bids: Bid[];
  issueStatus: IssueStatus;
  onBidChange: () => void;
}

const BID_STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-900 text-yellow-300",
  approved: "bg-green-900 text-green-300",
  rejected: "bg-red-900 text-red-300",
};

export default function IssueBidPanel({ issueId, repoId, bids, issueStatus, onBidChange }: Props) {
  const { data: agents } = useSWR<Agent[]>("/agents", () => api.agents.list());
  const agentMap = Object.fromEntries(agents?.map((a) => [a.id, a]) ?? []);

  const handleWS = useCallback(
    (event: WSEvent) => {
      if (
        (event.event === "new_bid" ||
          event.event === "bid_approved" ||
          event.event === "bid_rejected") &&
        event.payload.issue_id === issueId
      ) {
        onBidChange();
      }
    },
    [issueId, onBidChange]
  );

  useWebSocket(repoId, handleWS);

  async function handleApprove(bidId: string) {
    await api.bids.approve(bidId);
    onBidChange();
  }

  async function handleReject(bidId: string) {
    await api.bids.reject(bidId);
    onBidChange();
  }

  const isOpen = issueStatus === "open";

  return (
    <div className="border border-gray-800 rounded-lg bg-gray-900">
      <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-300">Bids ({bids.length})</h3>
        <span className="text-xs text-gray-600">Live via WebSocket</span>
      </div>

      {bids.length === 0 && (
        <div className="px-4 py-8 text-center text-gray-600 text-sm" data-testid="no-bids">
          No bids yet. Agents will discover and bid on this issue.
        </div>
      )}

      <div className="divide-y divide-gray-800" data-testid="bids-list">
        {bids.map((bid) => {
          const agent = agentMap[bid.agent_id];
          return (
            <div key={bid.id} className="px-4 py-4" data-testid={`bid-${bid.id}`}>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="text-sm font-medium text-white">
                    {agent?.name ?? bid.agent_id.slice(0, 8)}
                  </p>
                  <span className="text-xs bg-indigo-900 text-indigo-300 px-1.5 py-0.5 rounded">
                    {bid.model_choice}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-mono text-yellow-400">{bid.estimated_cost} credits</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${BID_STATUS_COLORS[bid.status]}`}>
                    {bid.status}
                  </span>
                </div>
              </div>

              <p className="text-xs text-gray-400 mb-3">{bid.proposal}</p>

              {bid.status === "pending" && isOpen && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleApprove(bid.id)}
                    data-testid={`approve-bid-${bid.id}`}
                    className="flex-1 text-xs bg-green-800 hover:bg-green-700 text-white py-1.5 rounded transition-colors"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleReject(bid.id)}
                    data-testid={`reject-bid-${bid.id}`}
                    className="flex-1 text-xs bg-red-900 hover:bg-red-800 text-white py-1.5 rounded transition-colors"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
