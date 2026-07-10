import type { ScoreEvent, ScoreProject } from "./index";

export type SnippetKind = "progression" | "groove" | "voicing";

export type Snippet = {
  id: string;
  name: string;
  kind: SnippetKind;
  tags: string[];
  targetLayerId: string;
  events: ScoreEvent[];
};

export type LibraryEntry = {
  id: string;
  title: string;
  kind: "project" | "snippet";
  tags: string[];
  summary: string;
};

export const snippetLibrary: Snippet[] = [
  {
    id: "ii-v-i-minor",
    name: "Minor ii-V-i",
    kind: "progression",
    tags: ["jazz", "cadence", "minor"],
    targetLayerId: "chords",
    events: [
      chordEvent("ii-v-i-bm7b5", "Bm7b5", 8, 2),
      chordEvent("ii-v-i-e7b9", "E7b9", 10, 2),
      chordEvent("ii-v-i-am6", "Am6", 12, 4)
    ]
  },
  {
    id: "half-time-hats",
    name: "Half-time hat lift",
    kind: "groove",
    tags: ["drums", "texture", "half-time"],
    targetLayerId: "drums",
    events: [
      noteEvent("half-hat-1", "F#2", 8, 0.25, 0.36),
      noteEvent("half-hat-2", "F#2", 9.5, 0.25, 0.30),
      noteEvent("half-hat-3", "F#2", 11, 0.25, 0.32)
    ]
  },
  {
    id: "open-tenths",
    name: "Open tenths",
    kind: "voicing",
    tags: ["piano", "register", "space"],
    targetLayerId: "bass",
    events: [
      noteEvent("tenths-low", "A2", 8, 1, 0.62),
      noteEvent("tenths-high", "C4", 8, 1, 0.54)
    ]
  }
];

export function searchSnippets(query: string): Snippet[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return snippetLibrary.map((snippet) => ({ ...snippet, events: [...snippet.events] }));
  }
  return snippetLibrary
    .filter((snippet) =>
      [snippet.name, snippet.kind, ...snippet.tags].some((value) => value.toLowerCase().includes(needle))
    )
    .map((snippet) => ({ ...snippet, events: [...snippet.events] }));
}

export function applySnippet(project: ScoreProject, snippetId: string): ScoreProject {
  const snippet = snippetLibrary.find((item) => item.id === snippetId);
  if (!snippet) {
    throw new Error(`Unknown snippet: ${snippetId}`);
  }
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === snippet.targetLayerId ? { ...layer, events: [...layer.events, ...snippet.events] } : layer
    )
  };
}

export function extractProgressionAsSnippet(
  project: ScoreProject,
  snippetId: string,
  name: string,
  startBeat = 0,
  endBeat = Number.POSITIVE_INFINITY
): Snippet {
  const chordLayer = project.layers.find((layer) => layer.id === "chords") ?? project.layers.find((layer) => layer.events.some((event) => event.kind === "chord"));
  if (!chordLayer) {
    throw new Error("No chord layer available for progression extraction.");
  }
  const events = chordLayer.events
    .filter((event) => event.kind === "chord" && event.startBeat >= startBeat && event.startBeat < endBeat)
    .map((event) => ({
      ...event,
      id: `${snippetId}-${event.id}`,
      startBeat: event.startBeat - startBeat,
      provenance: "ai-unreviewed" as const
    }));
  return {
    id: snippetId,
    name,
    kind: "progression",
    tags: ["extracted", project.key, `${project.bpm}bpm`],
    targetLayerId: chordLayer.id,
    events
  };
}

export function libraryIndex(projects: ScoreProject[], snippets: Snippet[] = snippetLibrary): LibraryEntry[] {
  return [
    ...projects.map((project) => ({
      id: project.id,
      title: project.title,
      kind: "project" as const,
      tags: [project.key, `${project.bpm}bpm`],
      summary: `${project.layers.length} layers, ${project.sections.length} section(s)`
    })),
    ...snippets.map((snippet) => ({
      id: snippet.id,
      title: snippet.name,
      kind: "snippet" as const,
      tags: snippet.tags,
      summary: `${snippet.kind} for ${snippet.targetLayerId}`
    }))
  ];
}

function noteEvent(
  id: string,
  pitch: string,
  startBeat: number,
  durationBeats: number,
  velocity: number
): ScoreEvent {
  return { kind: "note", id, pitch, startBeat, durationBeats, velocity, provenance: "ai-unreviewed" };
}

function chordEvent(id: string, symbol: string, startBeat: number, durationBeats: number): ScoreEvent {
  return { kind: "chord", id, symbol, startBeat, durationBeats, provenance: "ai-unreviewed" };
}
