#!/usr/bin/env node

import { appendBridgeEvent, drainBridgeEvents } from "./bridge-store.mjs";

const tools = [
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
      properties: { action: { type: "string", enum: ["play", "stop"] } }
    }
  },
  {
    name: "bridge_events",
    description: "Drain pending browser-bridge events for a running PatternForge page.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  }
];

const state = {
  pattern: JSON.stringify({ id: "pf-mcp-default", title: "MCP Scratch", layers: [] }, null, 2),
  pending: [],
  bridgeEvents: []
};

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  flushMessages();
});

function flushMessages() {
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd < 0) return;
    const header = buffer.slice(0, headerEnd);
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) {
      buffer = "";
      return;
    }
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (buffer.length < start + length) return;
    const payload = buffer.slice(start, start + length);
    buffer = buffer.slice(start + length);
    const request = JSON.parse(payload);
    write(handle(request));
  }
}

function handle(request) {
  const id = request.id ?? null;
  if (request.method === "initialize") {
    return ok(id, {
      protocolVersion: "2024-11-05",
      serverInfo: { name: "patternforge-agent-tools", version: "0.1.0" },
      capabilities: { tools: {} }
    });
  }
  if (request.method === "tools/list") {
    return ok(id, { tools });
  }
  if (request.method === "tools/call") {
    return callTool(id, String(request.params?.name ?? ""), request.params?.arguments ?? {});
  }
  return fail(id, -32601, `Unknown method: ${request.method}`);
}

function callTool(id, name, args) {
  if (name === "get_pattern") return toolResult(id, state.pattern);
  if (name === "propose_patch") {
    const proposal = {
      id: `proposal-${Date.now()}`,
      targetLayerId: String(args.targetLayerId ?? ""),
      rationale: String(args.rationale ?? ""),
      before: state.pattern,
      after: String(args.newCode ?? ""),
      status: "pending",
      createdAt: new Date().toISOString()
    };
    if (!proposal.targetLayerId || !proposal.rationale || !proposal.after) {
      return fail(id, -32602, "propose_patch requires targetLayerId, newCode, and rationale.");
    }
    state.pending.push(proposal);
    queueBridgeEvent({ id: `bridge-${proposal.id}`, kind: "proposal", proposal });
    return toolResult(id, JSON.stringify(proposal, null, 2));
  }
  if (name === "transport") {
    if (args.action !== "play" && args.action !== "stop") {
      return fail(id, -32602, "transport action must be play or stop.");
    }
    queueBridgeEvent({ id: `bridge-transport-${Date.now()}`, kind: "transport", action: args.action });
    return toolResult(id, JSON.stringify({ ok: true, action: args.action }, null, 2));
  }
  if (name === "bridge_events") {
    return toolResult(id, JSON.stringify(drainBridgeEvents(), null, 2));
  }
  return fail(id, -32602, `Unknown tool: ${name}`);
}

function toolResult(id, text) {
  return ok(id, { content: [{ type: "text", text }] });
}

function ok(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function fail(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function write(response) {
  const payload = JSON.stringify(response);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(payload, "utf8")}\r\n\r\n${payload}`);
}

function queueBridgeEvent(event) {
  state.bridgeEvents.push(event);
  appendBridgeEvent(event);
}
