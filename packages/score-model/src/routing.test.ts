import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  createOutputRoutingPlan,
  midiNoteToPitch,
  recordMidiInputToLayer,
  renderWavPreviewArtifact,
  wavFileSummary
} from "./routing";

describe("output routing and render helpers", () => {
  it("creates deterministic WebMIDI and OSC route plans without touching hardware", () => {
    const plan = createOutputRoutingPlan(createDemoProject(), "2026-07-07T08:00:00.000Z", "Studio Port", "127.0.0.1", 57120);
    expect(plan.webMidi.map((route) => route.channel)).toEqual([1, 2, 3]);
    expect(plan.webMidi[0]).toMatchObject({ kind: "webmidi", layerId: "drums", deviceName: "Studio Port" });
    expect(plan.osc[1]).toMatchObject({ kind: "osc", layerId: "bass", address: "/patternforge/bass", port: 57120 });
    expect(plan.safety.noHardwareAccessDuringPlanning).toBe(true);
  });

  it("records captured MIDI notes into a selected layer with optional quantization", () => {
    const result = recordMidiInputToLayer(
      createDemoProject(),
      "bass",
      [{ midiNote: 60, startBeat: 0.37, durationBeats: 0.62, velocity: 0.5 }],
      { quantizeBeats: 0.25 }
    );
    const note = result.project.layers.find((layer) => layer.id === "bass")?.events.find((event) => event.id === "midi-in-bass-1");
    expect(result.importedCount).toBe(1);
    expect(note).toMatchObject({ kind: "note", pitch: "C4", startBeat: 0.25, durationBeats: 0.5, velocity: 0.5 });
  });

  it("converts MIDI note numbers to readable pitches", () => {
    expect(midiNoteToPitch(69)).toBe("A4");
    expect(midiNoteToPitch(61)).toBe("C#4");
  });

  it("renders a deterministic WAV preview artifact with a valid RIFF/WAVE header", () => {
    const artifact = renderWavPreviewArtifact(createDemoProject(), 1, 8000);
    const bytes = Uint8Array.from(atob(artifact.content), (char) => char.charCodeAt(0));
    expect(artifact).toMatchObject({ path: "audio/preview.wav", kind: "wav", encoding: "base64", sampleRate: 8000 });
    expect(wavFileSummary(bytes)).toMatchObject({ riff: "RIFF", wave: "WAVE", sampleRate: 8000, bitsPerSample: 16 });
    expect(artifact.bytes).toBeGreaterThan(44);
  });
});
