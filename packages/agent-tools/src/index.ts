import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import type { HistoryNode, Proposal, ScoreProject } from "@patternforge/score-model";
import { createGitCommitPlan, createProposal, materializeHistoryCommit } from "@patternforge/score-model";

export type TransportAction = "play" | "stop";

export type BridgeEvent =
  | { id: string; kind: "proposal"; proposal: Proposal }
  | { id: string; kind: "transport"; action: TransportAction };

export type GitHistoryCommitResult = {
  ok: boolean;
  branch: string;
  commitHash?: string;
  files: string[];
  command: string[];
  stdout: string;
  stderr: string;
};

export class StudioBridgeState {
  private currentPattern: string | undefined;
  private events: BridgeEvent[] = [];

  syncPattern(pattern: string) {
    this.currentPattern = pattern;
    return { ok: true, patternBytes: new TextEncoder().encode(pattern).length };
  }

  getPatternFallback(fallback: string) {
    return this.currentPattern ?? fallback;
  }

  queueProposal(proposal: Proposal) {
    const event = { id: `bridge-${proposal.id}`, kind: "proposal", proposal } satisfies BridgeEvent;
    this.events.push(event);
    return event;
  }

  queueTransport(action: TransportAction) {
    const event = { id: `bridge-transport-${Date.now()}`, kind: "transport", action } satisfies BridgeEvent;
    this.events.push(event);
    return event;
  }

  drainEvents() {
    const drained = [...this.events];
    this.events = [];
    return drained;
  }

  peekEvents() {
    return [...this.events];
  }
}

export class ProposalToolSurface {
  private currentProject: ScoreProject;
  private pending: Proposal[] = [];
  private bridge?: StudioBridgeState;

  constructor(project: ScoreProject, bridge?: StudioBridgeState) {
    this.currentProject = project;
    this.bridge = bridge;
  }

  getPattern() {
    return this.bridge?.getPatternFallback(JSON.stringify(this.currentProject, null, 2)) ?? JSON.stringify(this.currentProject, null, 2);
  }

  proposePatch(targetLayerId: string, newCode: string, rationale: string) {
    const proposal = createProposal(this.currentProject, rationale, targetLayerId, newCode);
    this.pending.push(proposal);
    this.bridge?.queueProposal(proposal);
    return proposal;
  }

  pendingProposals() {
    return [...this.pending];
  }

  transport(action: TransportAction) {
    this.bridge?.queueTransport(action);
    return { ok: true, action };
  }

  bridgeEvents() {
    return this.bridge?.peekEvents() ?? [];
  }

  drainBridgeEvents() {
    return this.bridge?.drainEvents() ?? [];
  }

  commitHistory(rootDir: string, node: HistoryNode) {
    return commitHistorySnapshot(this.currentProject, node, rootDir);
  }
}

export function commitHistorySnapshot(
  project: ScoreProject,
  node: HistoryNode,
  rootDir: string,
  options: { authorName?: string; authorEmail?: string } = {}
): GitHistoryCommitResult {
  const plan = createGitCommitPlan(project, node);
  for (const file of materializeHistoryCommit(project, node)) {
    const path = join(rootDir, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.content);
  }
  runGit(rootDir, ["init"]);
  runGit(rootDir, ["config", "user.name", options.authorName ?? "PatternForge"]);
  runGit(rootDir, ["config", "user.email", options.authorEmail ?? "patternforge@local"]);
  runGit(rootDir, ["checkout", "-B", plan.branch]);
  const add = runGit(rootDir, ["add", ...plan.files]);
  const commit = runGit(rootDir, ["commit", "--allow-empty", "-m", plan.message]);
  const rev = runGit(rootDir, ["rev-parse", "HEAD"]);
  return {
    ok: commit.status === 0 && rev.status === 0,
    branch: plan.branch,
    commitHash: rev.stdout.trim() || undefined,
    files: plan.files,
    command: plan.command,
    stdout: [add.stdout, commit.stdout, rev.stdout].filter(Boolean).join("\n"),
    stderr: [add.stderr, commit.stderr, rev.stderr].filter(Boolean).join("\n")
  };
}

export type JsonRpcRequest = {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
};

export type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
};

export function listMcpTools() {
  return [
    {
      name: "get_pattern",
      description: "Return the current PatternForge score project as editable JSON.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false }
    },
    {
      name: "propose_patch",
      description: "Create a pending review proposal. This never mutates the running score.",
      inputSchema: {
        type: "object",
        required: ["targetLayerId", "newCode", "rationale"],
        properties: {
          targetLayerId: { type: "string" },
          newCode: { type: "string" },
          rationale: { type: "string" }
        }
      }
    },
    {
      name: "transport",
      description: "Request play or stop on the PatternForge transport.",
      inputSchema: {
        type: "object",
        required: ["action"],
        properties: {
          action: { type: "string", enum: ["play", "stop"] }
        }
      }
    },
    {
      name: "bridge_events",
      description: "Drain pending browser-bridge events for a running PatternForge page.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false }
    }
  ];
}

export function handleMcpRequest(surface: ProposalToolSurface, request: JsonRpcRequest): JsonRpcResponse {
  const id = request.id ?? null;
  if (request.method === "initialize") {
    return ok(id, {
      protocolVersion: "2024-11-05",
      serverInfo: { name: "patternforge-agent-tools", version: "0.1.0" },
      capabilities: { tools: {} }
    });
  }
  if (request.method === "tools/list") {
    return ok(id, { tools: listMcpTools() });
  }
  if (request.method === "tools/call") {
    const name = String(request.params?.name ?? "");
    const args = (request.params?.arguments ?? {}) as Record<string, unknown>;
    return callTool(surface, id, name, args);
  }
  return fail(id, -32601, `Unknown method: ${request.method}`);
}

export function encodeMcpMessage(response: JsonRpcResponse): string {
  const payload = JSON.stringify(response);
  return `Content-Length: ${new TextEncoder().encode(payload).length}\r\n\r\n${payload}`;
}

function callTool(
  surface: ProposalToolSurface,
  id: JsonRpcResponse["id"],
  name: string,
  args: Record<string, unknown>
) {
  if (name === "get_pattern") {
    return toolResult(id, surface.getPattern());
  }
  if (name === "propose_patch") {
    const targetLayerId = String(args.targetLayerId ?? "");
    const newCode = String(args.newCode ?? "");
    const rationale = String(args.rationale ?? "");
    if (!targetLayerId || !newCode || !rationale) {
      return fail(id, -32602, "propose_patch requires targetLayerId, newCode, and rationale.");
    }
    return toolResult(id, JSON.stringify(surface.proposePatch(targetLayerId, newCode, rationale), null, 2));
  }
  if (name === "transport") {
    const action = args.action;
    if (action !== "play" && action !== "stop") {
      return fail(id, -32602, "transport action must be play or stop.");
    }
    return toolResult(id, JSON.stringify(surface.transport(action), null, 2));
  }
  if (name === "bridge_events") {
    return toolResult(id, JSON.stringify(surface.drainBridgeEvents(), null, 2));
  }
  return fail(id, -32602, `Unknown tool: ${name}`);
}

function toolResult(id: JsonRpcResponse["id"], text: string) {
  return ok(id, { content: [{ type: "text", text }] });
}

function ok(id: JsonRpcResponse["id"], result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function fail(id: JsonRpcResponse["id"], code: number, message: string): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function runGit(cwd: string, args: string[]) {
  return spawnSync("git", args, { cwd, encoding: "utf8" });
}
