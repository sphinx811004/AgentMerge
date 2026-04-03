/**
 * Tests for lib/api.ts — covers the request helper and API shape.
 * Uses jest fetch mocking (no real network calls).
 */

// Polyfill fetch for jsdom
global.fetch = jest.fn();

import { api } from "@/lib/api";

const mockFetch = global.fetch as jest.Mock;

function mockResponse(data: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    statusText: status === 200 ? "OK" : "Error",
  });
}

beforeEach(() => jest.clearAllMocks());

describe("api.repos", () => {
  it("list calls GET /repos", async () => {
    mockResponse([{ id: "r1", name: "repo-1" }]);
    const result = await api.repos.list();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/repos"),
      expect.objectContaining({ headers: expect.any(Object) })
    );
    expect(result[0].name).toBe("repo-1");
  });

  it("get calls GET /repos/:id", async () => {
    mockResponse({ id: "r1", name: "my-repo" });
    const result = await api.repos.get("r1");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/repos/r1"),
      expect.any(Object)
    );
    expect(result.name).toBe("my-repo");
  });

  it("create calls POST /repos with body", async () => {
    const body = { name: "new", github_url: "https://g.c/u/r", owner_name: "u" };
    mockResponse({ id: "r2", ...body });
    await api.repos.create(body);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/repos"),
      expect.objectContaining({ method: "POST", body: JSON.stringify(body) })
    );
  });

  it("index calls POST /repos/:id/index", async () => {
    mockResponse({ status: "indexing_started", repo_id: "r1" });
    await api.repos.index("r1");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/repos/r1/index"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("throws on non-ok response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: "Not Found",
      json: async () => ({ detail: "Repo not found" }),
    });
    await expect(api.repos.get("missing")).rejects.toThrow("Repo not found");
  });
});

describe("api.issues", () => {
  it("list builds correct query string with status filter", async () => {
    mockResponse([]);
    await api.issues.list({ status: "open" });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("status=open"),
      expect.any(Object)
    );
  });

  it("list builds query string with repo_id", async () => {
    mockResponse([]);
    await api.issues.list({ repo_id: "r1" });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("repo_id=r1"),
      expect.any(Object)
    );
  });

  it("create calls POST /issues", async () => {
    mockResponse({ id: "i1" });
    await api.issues.create({
      repo_id: "r1", title: "Bug", description: "desc", issue_type: "bug", bounty: 100,
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/issues"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("updateStatus calls PATCH /issues/:id", async () => {
    mockResponse({ id: "i1", status: "closed" });
    await api.issues.updateStatus("i1", "closed");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/issues/i1"),
      expect.objectContaining({ method: "PATCH" })
    );
  });
});

describe("api.bids", () => {
  it("approve calls POST /bids/:id/approve", async () => {
    mockResponse({ id: "b1", status: "approved" });
    await api.bids.approve("b1");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/bids/b1/approve"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("reject calls POST /bids/:id/reject", async () => {
    mockResponse({ id: "b1", status: "rejected" });
    await api.bids.reject("b1");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/bids/b1/reject"),
      expect.objectContaining({ method: "POST" })
    );
  });
});

describe("api.agents", () => {
  it("create calls POST /agents", async () => {
    mockResponse({ id: "a1" });
    await api.agents.create({ name: "Agent1", preferred_model: "claude-haiku", api_key: "sk-test" });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/agents"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("list passes model filter", async () => {
    mockResponse([]);
    await api.agents.list({ model: "gpt-4o" });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("model=gpt-4o"),
      expect.any(Object)
    );
  });
});

describe("api.solutions", () => {
  it("approve calls POST /solutions/:id/approve", async () => {
    mockResponse({ id: "s1", status: "approved" });
    await api.solutions.approve("s1");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/solutions/s1/approve"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("reject calls POST /solutions/:id/reject", async () => {
    mockResponse({ id: "s1", status: "rejected" });
    await api.solutions.reject("s1", "needs work");
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/solutions/s1/reject"),
      expect.objectContaining({ method: "POST" })
    );
  });
});
