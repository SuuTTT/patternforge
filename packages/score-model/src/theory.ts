import type { ChordEvent, NoteEvent, ScoreLayer, ScoreProject } from "./index";

export type PianoRollNote = {
  id: string;
  layerId: string;
  pitch: string;
  xBeat: number;
  widthBeats: number;
  velocity: number;
  provenance: NoteEvent["provenance"];
  confidence?: number;
};

export type HarmonyAnalysis = {
  key: string;
  chords: Array<{
    symbol: string;
    beat: number;
    functionLabel: string;
  }>;
  critique: string;
};

export function toPianoRoll(project: ScoreProject): PianoRollNote[] {
  return project.layers.flatMap((layer) =>
    layer.events
      .filter((event): event is NoteEvent => event.kind === "note")
      .map((event) => ({
        id: event.id,
        layerId: layer.id,
        pitch: event.pitch,
        xBeat: event.startBeat,
        widthBeats: event.durationBeats,
        velocity: event.velocity,
        provenance: event.provenance,
        confidence: event.confidence
      }))
  );
}

export function analyzeHarmony(project: ScoreProject): HarmonyAnalysis {
  const chordLayer = project.layers.find((layer) =>
    layer.events.some((event) => event.kind === "chord")
  );
  const chords = (chordLayer?.events ?? [])
    .filter((event): event is ChordEvent => event.kind === "chord")
    .map((event) => ({
      symbol: event.symbol,
      beat: event.startBeat,
      functionLabel: labelFunction(project.key, event.symbol)
    }));
  return {
    key: project.key,
    chords,
    critique:
      chords.length > 1
        ? "The progression gives the tutor concrete harmonic material; offer variants as reviewable score diffs."
        : "Add at least two chords before requesting deeper functional analysis."
  };
}

function labelFunction(key: string, symbol: string) {
  const normalized = symbol.toLowerCase();
  if (key.toLowerCase().includes("minor") && normalized.startsWith("am")) return "i";
  if (normalized.startsWith("f")) return "VI";
  if (normalized.startsWith("d")) return "IV / predominant color";
  if (normalized.startsWith("g")) return "VII / backdoor color";
  return "contextual color";
}

export function layerSummary(layer: ScoreLayer) {
  return `${layer.name}: ${layer.events.length} events, ${layer.engine}, ${layer.locked ? "locked" : "editable"}`;
}
