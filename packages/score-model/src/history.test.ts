import { describe, expect, it } from "vitest";
import { addGeneratedEvents, createDemoProject, createGenerationBrief } from "./index";
import {
  branchHistoryFrom,
  createGitCommitPlan,
  createHistorySnapshot,
  materializeHistoryCommit,
  summarizeHistoryBranches
} from "./history";

describe("branchable score history", () => {
  it("creates deterministic snapshots with git commit plans", () => {
    const project = createDemoProject();
    const node = createHistorySnapshot(project, "before generation", {
      branch: "main",
      createdAt: "2026-07-08T00:00:00.000Z"
    });
    const again = createHistorySnapshot(project, "before generation", {
      branch: "main",
      createdAt: "2026-07-08T00:00:00.000Z"
    });
    const plan = createGitCommitPlan(project, node);
    expect(node).toEqual(again);
    expect(node.eventCount).toBeGreaterThan(0);
    expect(plan).toMatchObject({
      branch: "main",
      message: "PatternForge: before generation",
      metadata: { historyNodeId: node.id, projectHash: node.projectHash }
    });
    expect(plan.command).toEqual([
      "git",
      "add",
      "projects/pf-demo/score.json",
      "projects/pf-demo/manifest.json",
      `projects/pf-demo/history/${node.id}.json`,
      "&&",
      "git",
      "commit",
      "-m",
      "PatternForge: before generation"
    ]);
    expect(plan.files).toContain("projects/pf-demo/score.json");
  });

  it("branches from an earlier score snapshot without losing ancestry", () => {
    const base = createDemoProject();
    const generated = addGeneratedEvents(base, createGenerationBrief("bass", "answer", [2, 4]));
    const root = createHistorySnapshot(base, "root", {
      branch: "main",
      createdAt: "2026-07-08T00:00:00.000Z"
    });
    const branch = branchHistoryFrom(root, generated, "reharm-option-a", "try generated answer", "2026-07-08T00:01:00.000Z");
    const summary = summarizeHistoryBranches([root, branch]);
    expect(branch.parentId).toBe(root.id);
    expect(branch.projectHash).not.toBe(root.projectHash);
    expect(summary).toEqual([
      { name: "main", headId: root.id, parentId: undefined, nodeCount: 1 },
      { name: "reharm-option-a", headId: branch.id, parentId: root.id, nodeCount: 1 }
    ]);
  });

  it("materializes score, manifest, and history files for git persistence", () => {
    const project = createDemoProject();
    const node = createHistorySnapshot(project, "accepted edit", {
      branch: "main",
      createdAt: "2026-07-08T00:02:00.000Z"
    });
    const files = materializeHistoryCommit(project, node);
    const byPath = new Map(files.map((file) => [file.path, file.content]));
    const manifest = JSON.parse(byPath.get("projects/pf-demo/manifest.json") ?? "{}") as {
      historyNodeId?: string;
      projectHash?: string;
      files?: string[];
    };
    expect(files.map((file) => file.path)).toEqual([
      "projects/pf-demo/score.json",
      "projects/pf-demo/manifest.json",
      `projects/pf-demo/history/${node.id}.json`
    ]);
    expect(JSON.parse(byPath.get("projects/pf-demo/score.json") ?? "{}")).toMatchObject({ id: "pf-demo" });
    expect(JSON.parse(byPath.get(`projects/pf-demo/history/${node.id}.json`) ?? "{}")).toMatchObject({ id: node.id });
    expect(manifest).toMatchObject({ historyNodeId: node.id, projectHash: node.projectHash });
    expect(manifest.files).toContain(`projects/pf-demo/history/${node.id}.json`);
  });
});
