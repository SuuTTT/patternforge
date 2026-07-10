import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  exportProjectArtifacts,
  applyNotationEdit,
  concertPitchFromView,
  createNotationAnchors,
  layerToMidiFile,
  layerToMidiText,
  midiFileSummary,
  projectToMidiFile,
  projectToMusicXml,
  projectToNotationSummary,
  selectNotationAnchor,
  transposePitchForView
} from "./artifacts";

describe("project artifact export", () => {
  it("exports a manifest plus plain score-derived files", () => {
    const exported = exportProjectArtifacts(createDemoProject());
    expect(exported.manifest.files.map((file) => file.path)).toContain("project.json");
    expect(exported.manifest.files.map((file) => file.path)).toContain("score.musicxml");
    expect(exported.manifest.files.map((file) => file.path)).toContain("score.mid");
    expect(exported.artifacts.every((artifact) => artifact.derivedFrom === "score-model")).toBe(true);
    expect(exported.artifacts.find((artifact) => artifact.path === "manifest.json")?.content).toContain(
      "Midnight Sketch"
    );
    expect(exported.artifacts.find((artifact) => artifact.path === "score.mid")).toMatchObject({
      kind: "midi",
      encoding: "base64"
    });
  });

  it("creates per-layer MIDI text rows with numeric MIDI notes", () => {
    const project = createDemoProject();
    const bass = project.layers.find((layer) => layer.id === "bass");
    expect(bass).toBeDefined();
    const midi = layerToMidiText(project, bass!);
    expect(midi).toContain("project_id,layer_id,event_id,pitch,midi_note");
    expect(midi).toContain("A2,45");
  });

  it("creates binary Standard MIDI files from canonical note events", () => {
    const project = createDemoProject();
    const bass = project.layers.find((layer) => layer.id === "bass")!;
    const projectMidi = midiFileSummary(projectToMidiFile(project));
    const bassMidi = midiFileSummary(layerToMidiFile(project, bass));
    expect(projectMidi).toMatchObject({
      header: "MThd",
      format: 1,
      trackCount: 3,
      ticksPerQuarter: 480,
      hasTrackChunk: true
    });
    expect(bassMidi).toMatchObject({
      header: "MThd",
      format: 0,
      trackCount: 1,
      ticksPerQuarter: 480,
      hasTrackChunk: true
    });
    expect(bassMidi.byteLength).toBeGreaterThan(40);
  });

  it("creates concert-pitch piano grand-staff MusicXML from score events", () => {
    const xml = projectToMusicXml(createDemoProject());
    expect(xml).toContain("<score-partwise");
    expect(xml).toContain("<part-name>Piano</part-name>");
    expect(xml).toContain('<staves>2</staves>');
    expect(xml).toContain('<clef number="1"><sign>G</sign>');
    expect(xml).toContain('<clef number="2"><sign>F</sign>');
    expect(xml).toContain('<step>A</step>');
    expect(xml).toContain('<octave>2</octave>');
    expect(xml).toContain('<note><rest/>');
    expect(xml).not.toContain('<fingering>');
    expect(xml).not.toContain('<technical>');
    expect(xml).not.toContain('ai-unreviewed');
    expect(xml).not.toContain('human');
    expect(xml).not.toContain('pitch-view">written-bb');
  });

  it("keeps mixed-provenance MusicXML visually clean while retaining notes, rests, and chords", () => {
    const project = {
      ...createDemoProject(),
      layers: [
        {
          id: "piano",
          name: "Piano",
          engine: "strudel" as const,
          muted: false,
          solo: false,
          locked: false,
          events: [
            { kind: "note" as const, id: "human-low", pitch: "C3", startBeat: 0, durationBeats: 1, velocity: 0.8, provenance: "human" as const },
            { kind: "note" as const, id: "ai-high", pitch: "E4", startBeat: 0, durationBeats: 1, velocity: 0.7, provenance: "ai-unreviewed" as const },
            { kind: "note" as const, id: "ai-chord", pitch: "G4", startBeat: 0, durationBeats: 1, velocity: 0.7, provenance: "ai-unreviewed" as const },
            { kind: "note" as const, id: "human-later", pitch: "C4", startBeat: 2, durationBeats: 1, velocity: 0.75, provenance: "human" as const }
          ]
        }
      ]
    };
    const xml = projectToMusicXml(project, "concert");
    expect(xml).toContain('<staves>2</staves>');
    expect(xml).toContain('<staff>1</staff>');
    expect(xml).toContain('<staff>2</staff>');
    expect(xml).toContain('<chord/>');
    expect(xml).toContain('<note><rest/>');
    expect(xml).toContain('<step>C</step>');
    expect(xml).toContain('<step>E</step>');
    expect(xml).toContain('<step>G</step>');
    expect(xml).not.toContain('<fingering>');
    expect(xml).not.toContain('<technical>');
    expect(xml).not.toContain('ai-unreviewed');
    expect(xml).not.toContain('human');
  });

  it("exports B-flat written pitch views for transposing instruments", () => {
    expect(transposePitchForView("C4", "written-bb")).toBe("D4");
    const xml = projectToMusicXml(createDemoProject(), "written-bb");
    const summary = projectToNotationSummary(createDemoProject(), "written-bb");
    expect(xml).toContain("pitch-view\">written-bb");
    expect(xml).toContain("<step>B</step>");
    expect(summary.transposition).toContain("major second");
    expect(summary.anchorCount).toBeGreaterThan(0);
  });

  it("creates notation anchors that select matching piano-roll events", () => {
    const project = createDemoProject();
    const anchors = createNotationAnchors(project, "written-bb");
    const bassAnchor = anchors.find((anchor) => anchor.layerId === "bass" && anchor.eventId === "bass-a");
    expect(bassAnchor).toMatchObject({ partId: "P1", measureNumber: 1, label: "B2" });
    expect(selectNotationAnchor(project, bassAnchor!.id, "written-bb")).toEqual({ layerId: "bass", eventId: "bass-a" });
  });

  it("applies notation edits back into the canonical score model", () => {
    expect(concertPitchFromView("C3", "written-bb")).toBe("Bb2");
    const project = createDemoProject();
    const result = applyNotationEdit(
      project,
      "notation-bass-bass-a",
      { pitch: "C3", startBeat: 1, durationBeats: 0.5, velocity: 0.33 },
      "written-bb"
    );
    const bass = result.project.layers.find((layer) => layer.id === "bass")!;
    const note = bass.events.find((event) => event.kind === "note" && event.id === "bass-a");
    expect(result).toMatchObject({ changed: true, selection: { layerId: "bass", eventId: "bass-a" } });
    expect(note).toMatchObject({ pitch: "Bb2", startBeat: 1, durationBeats: 0.5, velocity: 0.33 });
    expect(createNotationAnchors(result.project, "written-bb").find((anchor) => anchor.eventId === "bass-a")?.label).toBe("C3");
  });

  it("blocks notation edits on missing anchors and locked layers", () => {
    const project = createDemoProject();
    expect(applyNotationEdit(project, "notation-chords-am", { pitch: "C4" })).toMatchObject({
      changed: false,
      reason: "anchor-not-found"
    });
    const locked = { ...project, layers: project.layers.map((layer) => (layer.id === "bass" ? { ...layer, locked: true } : layer)) };
    expect(applyNotationEdit(locked, "notation-bass-bass-a", { pitch: "D3" })).toMatchObject({
      changed: false,
      reason: "locked-layer"
    });
  });
});


  it("windows dense long piano MusicXML without empty trailing staves", () => {
    const events = Array.from({ length: 1448 }, (_, index) => ({
      kind: "note" as const,
      id: `dense-${index}`,
      pitch: index % 3 === 0 ? "C3" : index % 3 === 1 ? "E4" : "G5",
      startBeat: Number(((index % 416) + (index % 4) * 0.25).toFixed(2)),
      durationBeats: 0.25,
      velocity: 0.7,
      provenance: "ai-unreviewed" as const
    }));
    const project = { ...createDemoProject(), title: "Dense Long Piano", sections: [{ id: "all", name: "All", startBeat: 0, endBeat: 416 }], layers: [{ id: "piano", name: "Piano", engine: "strudel" as const, muted: false, solo: false, locked: false, events }] };
    const summary = projectToNotationSummary(project, "concert", { startMeasure: 9, measureCount: 8 });
    const xml = projectToMusicXml(project, "concert", { startMeasure: 9, measureCount: 8 });
    expect(summary.measureCount).toBe(104);
    expect(summary.visibleMeasureRange).toEqual([9, 16]);
    expect(xml).toContain('<measure number="9">');
    expect(xml).toContain('<measure number="16">');
    expect(xml).not.toContain('<measure number="17">');
    expect(xml).toContain('<chord/>');
    expect(xml).toContain('<staff>1</staff>');
    expect(xml).toContain('<staff>2</staff>');
    expect(xml).not.toContain('<fingering>');
    expect(xml).not.toContain('ai-unreviewed');
  });
