export type Provenance =
  | "human"
  | "ai-unreviewed"
  | "ai-accepted"
  | "ai-edited";

export type NoteEvent = {
  kind: "note";
  id: string;
  pitch: string;
  startBeat: number;
  durationBeats: number;
  velocity: number;
  provenance: Provenance;
  confidence?: number;
  origin?: string;
};

export type ChordEvent = {
  kind: "chord";
  id: string;
  symbol: string;
  startBeat: number;
  durationBeats: number;
  provenance: Provenance;
};

export type ScoreEvent = NoteEvent | ChordEvent;

export type ScoreLayer = {
  id: string;
  name: string;
  engine: "strudel" | "glicol";
  muted: boolean;
  solo: boolean;
  locked: boolean;
  events: ScoreEvent[];
};

export type ScoreProject = {
  id: string;
  title: string;
  bpm: number;
  key: string;
  sections: Array<{ id: string; name: string; startBeat: number; endBeat: number }>;
  layers: ScoreLayer[];
};

export type Proposal = {
  id: string;
  targetLayerId: string;
  rationale: string;
  before: string;
  after: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
};

export function createDemoProject(): ScoreProject {
  return {
    id: "pf-demo",
    title: "Midnight Sketch",
    bpm: 92,
    key: "A minor",
    sections: [{ id: "intro", name: "Intro", startBeat: 0, endBeat: 16 }],
    layers: [
      {
        id: "drums",
        name: "Drums",
        engine: "strudel",
        muted: false,
        solo: false,
        locked: false,
        events: [
          note("kick", "C2", 0, 1, 0.9, "human"),
          note("snare", "D2", 2, 1, 0.78, "human"),
          note("hat", "F#2", 1, 0.5, 0.5, "human"),
          note("hat-2", "F#2", 3, 0.5, 0.48, "human")
        ]
      },
      {
        id: "bass",
        name: "Bass",
        engine: "strudel",
        muted: false,
        solo: false,
        locked: false,
        events: [
          note("bass-a", "A2", 0, 1, 0.82, "human"),
          note("bass-e", "E2", 2, 1, 0.78, "human")
        ]
      },
      {
        id: "chords",
        name: "Chords",
        engine: "strudel",
        muted: false,
        solo: false,
        locked: false,
        events: [
          chord("am", "Am7", 0, 4, "human"),
          chord("f", "Fmaj7", 4, 4, "human")
        ]
      }
    ]
  };
}

export function note(
  id: string,
  pitch: string,
  startBeat: number,
  durationBeats: number,
  velocity: number,
  provenance: Provenance
): NoteEvent {
  return { kind: "note", id, pitch, startBeat, durationBeats, velocity, provenance };
}

export function chord(
  id: string,
  symbol: string,
  startBeat: number,
  durationBeats: number,
  provenance: Provenance
): ChordEvent {
  return { kind: "chord", id, symbol, startBeat, durationBeats, provenance };
}

export function serializeProject(project: ScoreProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseProject(json: string): ScoreProject {
  const parsed = JSON.parse(json) as ScoreProject;
  if (!parsed.layers?.length) {
    throw new Error("Invalid score project: missing layers.");
  }
  return parsed;
}

export function summarizeProvenance(project: ScoreProject): Record<Provenance, number> {
  const summary: Record<Provenance, number> = {
    human: 0,
    "ai-unreviewed": 0,
    "ai-accepted": 0,
    "ai-edited": 0
  };
  for (const layer of project.layers) {
    for (const event of layer.events) {
      summary[event.provenance] += 1;
    }
  }
  return summary;
}

export function createProposal(
  project: ScoreProject,
  rationale: string,
  targetLayerId: string,
  after: string
): Proposal {
  const target = project.layers.find((layer) => layer.id === targetLayerId);
  if (!target) {
    throw new Error(`Unknown layer: ${targetLayerId}`);
  }
  return {
    id: `proposal-${Date.now()}`,
    targetLayerId,
    rationale,
    before: target.events.map((event) => eventToBrief(event)).join("\n"),
    after,
    status: "pending",
    createdAt: new Date().toISOString()
  };
}

export function acceptProposal(project: ScoreProject, proposal: Proposal): ScoreProject {
  if (proposal.status !== "pending") {
    throw new Error("Only pending proposals can be accepted.");
  }
  return {
    ...project,
    layers: project.layers.map((layer) => {
      if (layer.id !== proposal.targetLayerId) return layer;
      const generated = note(
        `ai-${proposal.id}`,
        layer.id === "chords" ? "C4" : "A2",
        8,
        2,
        0.72,
        "ai-accepted"
      );
      return { ...layer, events: [...layer.events, generated] };
    })
  };
}

export function rejectProposal(proposal: Proposal): Proposal {
  return { ...proposal, status: "rejected" };
}

export function eventToBrief(event: ScoreEvent): string {
  if (event.kind === "note") {
    return `${event.pitch}@${event.startBeat}+${event.durationBeats} ${event.provenance}`;
  }
  return `${event.symbol}@${event.startBeat}+${event.durationBeats} ${event.provenance}`;
}

export * from "./theory";
export * from "./exchange";
export * from "./generation";
export * from "./education";
export * from "./arrangement";
export * from "./library";
export * from "./artifacts";
export * from "./locks";
export * from "./ingestion";
export * from "./editor";
export * from "./routing";
export * from "./rollGeometry";
export * from "./engine";
export * from "./history";

export * from "./helpWiki";
export * from "./helpTutorial";
