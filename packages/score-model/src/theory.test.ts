import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import { analyzeHarmony, toPianoRoll } from "./theory";

describe("music analysis projections", () => {
  it("projects score notes into piano-roll coordinates", () => {
    const notes = toPianoRoll(createDemoProject());
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[0]).toHaveProperty("xBeat");
    expect(notes[0]).toHaveProperty("provenance");
  });

  it("projects transcription confidence into piano-roll notes", () => {
    const project = createDemoProject();
    const first = project.layers[0].events[0];
    if (first.kind !== "note") throw new Error("expected note");
    project.layers[0].events[0] = { ...first, confidence: 0.64 };
    const notes = toPianoRoll(project);
    expect(notes[0]).toMatchObject({ confidence: 0.64 });
  });

  it("grounds harmony analysis in the project chord layer", () => {
    const analysis = analyzeHarmony(createDemoProject());
    expect(analysis.chords.map((chord) => chord.functionLabel)).toContain("i");
    expect(analysis.critique).toMatch(/reviewable score diffs/);
  });
});
