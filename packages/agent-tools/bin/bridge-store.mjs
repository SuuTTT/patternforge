import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

export function bridgeFilePath() {
  return process.env.PATTERNFORGE_BRIDGE_FILE || path.join(os.tmpdir(), "patternforge-bridge-events.jsonl");
}

export function appendBridgeEvent(event, filePath = bridgeFilePath()) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(event)}\n`, "utf8");
}

export function drainBridgeEvents(filePath = bridgeFilePath()) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, "utf8");
  fs.writeFileSync(filePath, "", "utf8");
  return content
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function commitHistoryFromBridge(body, rootDir = process.env.PATTERNFORGE_PROJECT_ROOT || path.join(process.cwd(), "runtime", "projects")) {
  const project = body?.project;
  const node = body?.node;
  if (!project?.id || !node?.id) {
    return { ok: false, error: "project_and_history_node_required" };
  }
  const projectDir = path.join(rootDir, String(project.id));
  const files = [
    {
      rel: `projects/${project.id}/score.json`,
      content: `${JSON.stringify(project, null, 2)}\n`
    },
    {
      rel: `projects/${project.id}/manifest.json`,
      content: `${JSON.stringify({
        projectId: project.id,
        title: project.title,
        branch: node.branch || "main",
        historyNodeId: node.id,
        projectHash: node.projectHash,
        parentId: node.parentId || null,
        files: [
          `projects/${project.id}/score.json`,
          `projects/${project.id}/manifest.json`,
          `projects/${project.id}/history/${node.id}.json`
        ],
        generatedAt: node.createdAt
      }, null, 2)}\n`
    },
    {
      rel: `projects/${project.id}/history/${node.id}.json`,
      content: `${JSON.stringify(node, null, 2)}\n`
    }
  ];
  fs.mkdirSync(projectDir, { recursive: true });
  for (const file of files) {
    const target = path.join(projectDir, file.rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content, "utf8");
  }
  runGit(projectDir, ["init"]);
  runGit(projectDir, ["config", "user.name", "PatternForge"]);
  runGit(projectDir, ["config", "user.email", "patternforge@local"]);
  runGit(projectDir, ["checkout", "-B", node.branch || "main"]);
  const add = runGit(projectDir, ["add", ...files.map((file) => file.rel)]);
  const commit = runGit(projectDir, ["commit", "--allow-empty", "-m", `PatternForge: ${node.label || "accepted change"}`]);
  const rev = runGit(projectDir, ["rev-parse", "HEAD"]);
  return {
    ok: commit.status === 0 && rev.status === 0,
    projectDir,
    branch: node.branch || "main",
    commitHash: rev.stdout.trim() || null,
    files: files.map((file) => file.rel),
    stdout: [add.stdout, commit.stdout, rev.stdout].filter(Boolean).join("\n"),
    stderr: [add.stderr, commit.stderr, rev.stderr].filter(Boolean).join("\n")
  };
}

function runGit(cwd, args) {
  return spawnSync("git", args, { cwd, encoding: "utf8" });
}
