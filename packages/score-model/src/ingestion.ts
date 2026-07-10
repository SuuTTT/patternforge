import { note, type NoteEvent, type ScoreLayer, type ScoreProject } from "./index";

export type AudioJobKind = "separation" | "transcription" | "analysis";
export type AudioJobStatus = "queued" | "running" | "completed" | "failed";

export type AudioJob = {
  id: string;
  kind: AudioJobKind;
  adapter: string;
  status: AudioJobStatus;
  inputPath: string;
  privacy: "local-only" | "cloud-opt-in";
  progressPct: number;
  outputPaths: string[];
};

export type TranscribedNote = {
  id: string;
  pitch: string;
  startBeat: number;
  durationBeats: number;
  velocity: number;
  confidence: number;
};

export type AnalysisResult = {
  tempoBpm: number;
  key: string;
  sections: ScoreProject["sections"];
  chords: Array<{ beat: number; symbol: string; confidence: number }>;
};

export type CorrectionAuditionMode = "original-audio" | "transcription";

export type TranscriptionCorrectionSession = {
  id: string;
  sourceAudioPath: string;
  layerId: string;
  auditionMode: CorrectionAuditionMode;
  lowConfidenceThreshold: number;
  lowConfidenceNoteIds: string[];
  quantizeStrength: number;
};

export function createSeparationJob(inputPath: string, stemCount = 4): AudioJob {
  return {
    id: `separate-${stableId(inputPath)}-${stemCount}`,
    kind: "separation",
    adapter: `demucs-htdemucs-${stemCount}stem`,
    status: "queued",
    inputPath,
    privacy: "local-only",
    progressPct: 0,
    outputPaths: ["vocals.wav", "drums.wav", "bass.wav", "other.wav"].slice(0, stemCount)
  };
}

export function createTranscriptionJob(inputPath: string, instrumentHint: "piano" | "wind" | "bass" = "piano"): AudioJob {
  return {
    id: `transcribe-${stableId(inputPath)}-${instrumentHint}`,
    kind: "transcription",
    adapter: `basic-pitch-${instrumentHint}`,
    status: "queued",
    inputPath,
    privacy: "local-only",
    progressPct: 0,
    outputPaths: [`${stripExtension(inputPath)}.mid`, `${stripExtension(inputPath)}.notes.json`]
  };
}

export function completeJob(job: AudioJob): AudioJob {
  return { ...job, status: "completed", progressPct: 100 };
}

export function transcribedNotesToLayer(layerId: string, name: string, notes: TranscribedNote[]): ScoreLayer {
  return {
    id: layerId,
    name,
    engine: "strudel",
    muted: false,
    solo: false,
    locked: false,
    events: notes.map((item) => ({
      ...note(item.id, item.pitch, item.startBeat, item.durationBeats, item.velocity, confidenceProvenance(item.confidence)),
      confidence: item.confidence,
      origin: "audio-transcription"
    }))
  };
}

export function createCorrectionSession(
  sourceAudioPath: string,
  layer: ScoreLayer,
  notes: TranscribedNote[],
  lowConfidenceThreshold = 0.85,
  quantizeStrength = 0.5
): TranscriptionCorrectionSession {
  return {
    id: `correction-${stableId(sourceAudioPath)}-${layer.id}`,
    sourceAudioPath,
    layerId: layer.id,
    auditionMode: "transcription",
    lowConfidenceThreshold,
    lowConfidenceNoteIds: lowConfidenceNotes(notes, lowConfidenceThreshold).map((item) => item.id),
    quantizeStrength: clamp(quantizeStrength, 0, 1)
  };
}

export function toggleCorrectionAudition(session: TranscriptionCorrectionSession): TranscriptionCorrectionSession {
  return {
    ...session,
    auditionMode: session.auditionMode === "transcription" ? "original-audio" : "transcription"
  };
}

export function lowConfidenceNotes(notes: TranscribedNote[], threshold = 0.85): TranscribedNote[] {
  return notes.filter((item) => item.confidence < threshold);
}

export function quantizeTranscribedNotes(
  notes: TranscribedNote[],
  resolution = 0.25,
  strength = 1
): TranscribedNote[] {
  const amount = clamp(strength, 0, 1);
  return notes.map((item) => {
    const quantizedStart = quantize(item.startBeat, resolution);
    const quantizedDuration = Math.max(resolution, quantize(item.durationBeats, resolution));
    return {
      ...item,
      startBeat: blend(item.startBeat, quantizedStart, amount),
      durationBeats: blend(item.durationBeats, quantizedDuration, amount)
    };
  });
}

export function markTranscriptionEdit(layer: ScoreLayer, eventId: string): ScoreLayer {
  return {
    ...layer,
    events: layer.events.map((event) =>
      event.kind === "note" && event.id === eventId ? { ...event, provenance: "ai-edited" } : event
    )
  };
}

export function attachAnalysis(project: ScoreProject, analysis: AnalysisResult): ScoreProject {
  return {
    ...project,
    bpm: analysis.tempoBpm,
    key: analysis.key,
    sections: analysis.sections.length ? analysis.sections : project.sections,
    layers: project.layers.map((layer) =>
      layer.id === "chords"
        ? {
            ...layer,
            events: [
              ...layer.events.filter((event) => !event.id.startsWith("analysis-chord-")),
              ...analysis.chords.map((chord) => ({
                kind: "chord" as const,
                id: `analysis-chord-${chord.beat}`,
                symbol: chord.symbol,
                startBeat: chord.beat,
                durationBeats: 1,
                provenance: "ai-unreviewed" as const
              }))
            ]
          }
        : layer
    )
  };
}

export function ingestionPlan(inputPath: string) {
  const separation = createSeparationJob(inputPath);
  return {
    inputPath,
    jobs: [separation, createTranscriptionJob(separation.outputPaths[2] ?? "bass.wav", "bass")],
    adapters: ["demucs", "basic-pitch", "template-chord-analysis"],
    gpuRequired: false,
    privacy: "recordings stay local unless cloud adapter is explicitly selected"
  };
}

function confidenceProvenance(_confidence: number): NoteEvent["provenance"] {
  return "ai-unreviewed";
}

function quantize(value: number, resolution: number): number {
  return Number((Math.round(value / resolution) * resolution).toFixed(4));
}

function blend(value: number, target: number, amount: number): number {
  return Number((value + (target - value) * amount).toFixed(4));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function stableId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "audio";
}

function stripExtension(value: string): string {
  return value.replace(/\.[^.]+$/, "");
}
