import { describe, expect, it } from "vitest";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDemoProject, createHistorySnapshot } from "@patternforge/score-model";
import { commitHistorySnapshot, encodeMcpMessage, handleMcpRequest, listMcpTools, ProposalToolSurface, StudioBridgeState } from "./index";

describe("agent tool surface", () => {
  it("stores proposals without mutating the active pattern", () => {
    const tool = new ProposalToolSurface(createDemoProject());
    const before = tool.getPattern();
    const proposal = tool.proposePatch("bass", "n(0 7 5)", "add a bass answer");
    expect(proposal.status).toBe("pending");
    expect(tool.pendingProposals()).toHaveLength(1);
    expect(tool.getPattern()).toBe(before);
  });

  it("exposes transport commands as typed actions", () => {
    const tool = new ProposalToolSurface(createDemoProject());
    expect(tool.transport("play")).toEqual({ ok: true, action: "play" });
  });

  it("lists MCP tools for stdio agent clients", () => {
    expect(listMcpTools().map((tool) => tool.name)).toEqual([
      "get_pattern",
      "propose_patch",
      "transport",
      "bridge_events"
    ]);
  });

  it("handles MCP tool calls without applying proposals", () => {
    const tool = new ProposalToolSurface(createDemoProject());
    const before = tool.getPattern();
    const response = handleMcpRequest(tool, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "propose_patch",
        arguments: {
          targetLayerId: "bass",
          newCode: "n(0 7 5)",
          rationale: "add a bass answer"
        }
      }
    });
    expect(response.error).toBeUndefined();
    expect(tool.pendingProposals()).toHaveLength(1);
    expect(tool.getPattern()).toBe(before);
  });

  it("queues proposal and transport events for a browser bridge", () => {
    const bridge = new StudioBridgeState();
    const tool = new ProposalToolSurface(createDemoProject(), bridge);
    tool.proposePatch("bass", "n(0 7 5)", "add a bass answer");
    tool.transport("play");
    expect(tool.bridgeEvents().map((event) => event.kind)).toEqual(["proposal", "transport"]);
    expect(tool.drainBridgeEvents()).toHaveLength(2);
    expect(tool.bridgeEvents()).toHaveLength(0);
  });

  it("lets a browser bridge sync the active pattern for get_pattern", () => {
    const bridge = new StudioBridgeState();
    bridge.syncPattern("{\"id\":\"browser-project\"}");
    const tool = new ProposalToolSurface(createDemoProject(), bridge);
    expect(tool.getPattern()).toContain("browser-project");
  });

  it("encodes JSON-RPC responses with MCP content-length framing", () => {
    const encoded = encodeMcpMessage({ jsonrpc: "2.0", id: 1, result: { ok: true } });
    expect(encoded).toMatch(/^Content-Length: \d+\r\n\r\n/);
  });

  it("materializes accepted score history and creates a real git commit", () => {
    const project = createDemoProject();
    const node = createHistorySnapshot(project, "accepted generation", {
      branch: "main",
      createdAt: "2026-07-08T00:10:00.000Z"
    });
    const root = mkdtempSync(join(tmpdir(), "patternforge-history-"));
    const result = commitHistorySnapshot(project, node, root);
    expect(result.ok).toBe(true);
    expect(result.commitHash).toMatch(/^[a-f0-9]{40}$/);
    expect(existsSync(join(root, "projects/pf-demo/score.json"))).toBe(true);
    expect(existsSync(join(root, `projects/pf-demo/history/${node.id}.json`))).toBe(true);
    expect(result.command.join(" ")).toContain("git add projects/pf-demo/score.json");
  });
});
