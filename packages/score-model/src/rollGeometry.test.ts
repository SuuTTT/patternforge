import { describe, expect, it } from "vitest";
import { createRollTimeline, clientXToBeat, projectBeatExtent, rollNoteGeometry } from "./rollGeometry";
import type { ScoreProject } from "./index";

function longProject(): ScoreProject {
  return {
    id: "long",
    title: "Long Piano",
    bpm: 120,
    key: "C major",
    sections: [{ id: "all", name: "All", startBeat: 0, endBeat: 416 }],
    layers: [{ id: "piano", name: "Piano", engine: "strudel", muted: false, solo: false, locked: false, events: [
      { kind: "note", id: "early", pitch: "C4", startBeat: 0, durationBeats: 0.25, velocity: 0.8, provenance: "human" },
      { kind: "note", id: "late", pitch: "E4", startBeat: 408, durationBeats: 1, velocity: 0.8, provenance: "human" }
    ] }]
  };
}

describe("roll geometry", () => {
  it("sizes the timeline from the real project extent", () => {
    const timeline = createRollTimeline(longProject(), 24);
    expect(projectBeatExtent(longProject())).toBeGreaterThanOrEqual(420);
    expect(timeline.widthPx).toBeGreaterThan(9000);
  });

  it("keeps late notes at their actual pixel position without percent clamping", () => {
    const timeline = createRollTimeline(longProject(), 24);
    const early = rollNoteGeometry({ xBeat: 0, widthBeats: 0.25, pitch: "C4" }, ["E4", "C4"], timeline);
    const late = rollNoteGeometry({ xBeat: 408, widthBeats: 1, pitch: "E4" }, ["E4", "C4"], timeline);
    expect(early.leftPx).toBe(0);
    expect(late.leftPx).toBe(9792);
    expect(early.widthPx).toBe(7);
  });

  it("maps pointer x through horizontal scroll and zoom", () => {
    const timeline = createRollTimeline(longProject(), 32);
    expect(clientXToBeat(120, 20, 3200, timeline, 0.25)).toBe(103.25);
    expect(createRollTimeline(longProject(), 64).widthPx).toBeGreaterThan(timeline.widthPx);
  });
});
