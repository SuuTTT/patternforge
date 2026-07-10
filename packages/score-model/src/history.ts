import type { ScoreProject } from "./index";

export type HistoryNode = {
  id: string;
  projectId: string;
  parentId?: string;
  branch: string;
  label: string;
  createdAt: string;
  projectHash: string;
  layerCount: number;
  eventCount: number;
};

export type HistoryBranch = {
  name: string;
  headId: string;
  parentId?: string;
  nodeCount: number;
};

export type GitCommitPlan = {
  branch: string;
  message: string;
  files: string[];
  command: string[];
  metadata: {
    historyNodeId: string;
    projectHash: string;
    parentId?: string;
  };
};

export type MaterializedHistoryFile = {
  path: string;
  content: string;
};

export function createHistorySnapshot(
  project: ScoreProject,
  label: string,
  options: {
    parentId?: string;
    branch?: string;
    createdAt?: string;
  } = {}
): HistoryNode {
  const projectHash = hashProject(project);
  return {
    id: `hist-${project.id}-${projectHash.slice(0, 10)}`,
    projectId: project.id,
    parentId: options.parentId,
    branch: options.branch ?? "main",
    label,
    createdAt: options.createdAt ?? "1970-01-01T00:00:00.000Z",
    projectHash,
    layerCount: project.layers.length,
    eventCount: project.layers.reduce((sum, layer) => sum + layer.events.length, 0)
  };
}

export function branchHistoryFrom(
  parent: HistoryNode,
  project: ScoreProject,
  branchName: string,
  label: string,
  createdAt = parent.createdAt
): HistoryNode {
  return createHistorySnapshot(project, label, {
    parentId: parent.id,
    branch: branchName,
    createdAt
  });
}

export function summarizeHistoryBranches(nodes: HistoryNode[]): HistoryBranch[] {
  const byBranch = new Map<string, HistoryNode[]>();
  for (const node of nodes) {
    byBranch.set(node.branch, [...(byBranch.get(node.branch) ?? []), node]);
  }
  return [...byBranch.entries()]
    .map(([name, branchNodes]) => {
      const ordered = [...branchNodes].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      const head = ordered.at(-1) ?? branchNodes[0];
      return {
        name,
        headId: head.id,
        parentId: ordered[0]?.parentId,
        nodeCount: ordered.length
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createGitCommitPlan(project: ScoreProject, node: HistoryNode): GitCommitPlan {
  const files = [
    `projects/${project.id}/score.json`,
    `projects/${project.id}/manifest.json`,
    `projects/${project.id}/history/${node.id}.json`
  ];
  return {
    branch: node.branch,
    message: `PatternForge: ${node.label}`,
    files,
    command: ["git", "add", ...files, "&&", "git", "commit", "-m", `PatternForge: ${node.label}`],
    metadata: {
      historyNodeId: node.id,
      projectHash: node.projectHash,
      parentId: node.parentId
    }
  };
}

export function materializeHistoryCommit(project: ScoreProject, node: HistoryNode): MaterializedHistoryFile[] {
  const plan = createGitCommitPlan(project, node);
  const manifest = {
    projectId: project.id,
    title: project.title,
    branch: plan.branch,
    historyNodeId: node.id,
    projectHash: node.projectHash,
    parentId: node.parentId ?? null,
    files: plan.files,
    generatedAt: node.createdAt
  };
  return [
    {
      path: `projects/${project.id}/score.json`,
      content: JSON.stringify(project, null, 2) + "\n"
    },
    {
      path: `projects/${project.id}/manifest.json`,
      content: JSON.stringify(manifest, null, 2) + "\n"
    },
    {
      path: `projects/${project.id}/history/${node.id}.json`,
      content: JSON.stringify(node, null, 2) + "\n"
    }
  ];
}

function hashProject(project: ScoreProject): string {
  const json = JSON.stringify(project);
  let hash = 2166136261;
  for (let index = 0; index < json.length; index += 1) {
    hash ^= json.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
