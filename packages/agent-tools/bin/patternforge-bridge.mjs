#!/usr/bin/env node

import http from "node:http";
import { commitHistoryFromBridge, drainBridgeEvents } from "./bridge-store.mjs";

const host = process.env.PATTERNFORGE_BRIDGE_HOST || "127.0.0.1";
const port = Number(process.env.PATTERNFORGE_BRIDGE_PORT || 18091);

const server = http.createServer((request, response) => {
  response.setHeader("access-control-allow-origin", "*");
  response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  response.setHeader("access-control-allow-headers", "content-type");
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method === "GET" && request.url?.startsWith("/bridge/events")) {
    writeJson(response, 200, { events: drainBridgeEvents() });
    return;
  }
  if (request.method === "POST" && request.url?.startsWith("/bridge/commit-history")) {
    readJson(request)
      .then((body) => writeJson(response, 200, commitHistoryFromBridge(body)))
      .catch((error) => writeJson(response, 400, { ok: false, error: error instanceof Error ? error.message : "invalid_json" }));
    return;
  }
  if (request.method === "GET" && request.url === "/health") {
    writeJson(response, 200, { ok: true, service: "patternforge-bridge" });
    return;
  }
  writeJson(response, 404, { error: "not_found" });
});

server.listen(port, host, () => {
  process.stderr.write(`patternforge bridge listening on http://${host}:${port}\n`);
});

function writeJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("request_too_large"));
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    request.on("error", reject);
  });
}
