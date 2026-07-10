import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  attachAnalysis,
  completeJob,
  createCorrectionSession,
  createSeparationJob,
  createTranscriptionJob,
  ingestionPlan,
  lowConfidenceNotes,
  markTranscriptionEdit,
  quantizeTranscribedNotes,
  toggleCorrectionAudition,
  transcribedNotesToLayer
} from "./ingestion";

describe("audio ingestion adapter contracts", () => {
  it("creates local-only Demucs and Basic Pitch job specs", () => {
    const separation = createSeparationJob("recordings/sketch.wav");
    const transcription = createTranscriptionJob("bass.wav", "bass");
    expect(separation.adapter).toContain("demucs");
    expect(transcription.adapter).toContain("basic-pitch");
    expect(separation.privacy).toBe("local-only");
    expect(completeJob(transcription).progressPct).toBe(100);
  });

  it("converts transcription notes into editable score-model events", () => {
    const layer = transcribedNotesToLayer("transcribed-bass", "Transcribed Bass", [
      { id: "n1", pitch: "A2", startBeat: 0, durationBeats: 1, velocity: 0.7, confidence: 0.95 },
      { id: "n2", pitch: "B2", startBeat: 1, durationBeats: 1, velocity: 0.6, confidence: 0.65 }
    ]);
    expect(layer.events).toHaveLength(2);
    expect(layer.events[0].provenance).toBe("ai-unreviewed");
    expect(layer.events[1].provenance).toBe("ai-unreviewed");
    expect(layer.events[1]).toMatchObject({ confidence: 0.65, origin: "audio-transcription" });
  });

  it("attaches tempo, key, section, and chord analysis to the project", () => {
    const first = attachAnalysis(createDemoProject(), {
      tempoBpm: 108,
      key: "C minor",
      sections: [{ id: "a", name: "A", startBeat: 0, endBeat: 8 }],
      chords: [{ beat: 0, symbol: "Cm7", confidence: 0.82 }]
    });
    const project = attachAnalysis(first, {
      tempoBpm: 110,
      key: "D minor",
      sections: [{ id: "b", name: "B", startBeat: 0, endBeat: 8 }],
      chords: [{ beat: 0, symbol: "Dm7", confidence: 0.8 }]
    });
    const generatedChords = project.layers.find((layer) => layer.id === "chords")?.events.filter((event) => event.id.startsWith("analysis-chord-"));
    expect(project.bpm).toBe(110);
    expect(project.key).toBe("D minor");
    expect(project.sections[0].name).toBe("B");
    expect(generatedChords).toHaveLength(1);
    expect(generatedChords?.[0]).toMatchObject({ symbol: "Dm7", provenance: "ai-unreviewed" });
  });

  it("builds a GPU-free local ingestion plan", () => {
    const plan = ingestionPlan("imports/demo.mp3");
    expect(plan.jobs.map((job) => job.kind)).toEqual(["separation", "transcription"]);
    expect(plan.jobs[1].inputPath).toBe("bass.wav");
    expect(plan.gpuRequired).toBe(false);
    expect(plan.privacy).toContain("local");
  });

  it("creates a transcription correction session with low-confidence flags and A/B audition", () => {
    const notes = [
      { id: "n1", pitch: "A2", startBeat: 0, durationBeats: 1, velocity: 0.7, confidence: 0.96 },
      { id: "n2", pitch: "B2", startBeat: 1.12, durationBeats: 0.61, velocity: 0.6, confidence: 0.65 }
    ];
    const layer = transcribedNotesToLayer("transcribed-bass", "Transcribed Bass", notes);
    const session = createCorrectionSession("imports/sketch.wav", layer, notes, 0.85, 0.5);
    expect(lowConfidenceNotes(notes, 0.85).map((item) => item.id)).toEqual(["n2"]);
    expect(session).toMatchObject({ layerId: "transcribed-bass", auditionMode: "transcription", lowConfidenceNoteIds: ["n2"] });
    expect(toggleCorrectionAudition(session).auditionMode).toBe("original-audio");
  });

  it("quantizes transcription notes with strength and marks manual corrections as edited", () => {
    const notes = [{ id: "n1", pitch: "A2", startBeat: 1.12, durationBeats: 0.61, velocity: 0.7, confidence: 0.96 }];
    const quantized = quantizeTranscribedNotes(notes, 0.25, 0.5);
    const layer = transcribedNotesToLayer("transcribed-bass", "Transcribed Bass", notes);
    const edited = markTranscriptionEdit(layer, "n1");
    expect(quantized[0]).toMatchObject({ startBeat: 1.06, durationBeats: 0.555 });
    expect(edited.events[0]).toMatchObject({ provenance: "ai-edited" });
  });
});
