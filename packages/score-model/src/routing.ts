import type { NoteEvent, ScoreLayer, ScoreProject } from "./index";

export type WebMidiRoute = {
  kind: "webmidi";
  layerId: string;
  channel: number;
  deviceName: string;
  muted: boolean;
};

export type OscRoute = {
  kind: "osc";
  layerId: string;
  address: string;
  host: string;
  port: number;
  muted: boolean;
};

export type OutputRoutingPlan = {
  projectId: string;
  generatedAt: string;
  webMidi: WebMidiRoute[];
  osc: OscRoute[];
  safety: {
    requiresUserGesture: boolean;
    sendsOnlyWhenEnabled: boolean;
    noHardwareAccessDuringPlanning: boolean;
  };
};

export type CapturedMidiNote = {
  id?: string;
  midiNote: number;
  startBeat: number;
  durationBeats: number;
  velocity: number;
  channel?: number;
};

export type MidiInputRecordOptions = {
  quantizeBeats?: number | "none";
  provenance?: NoteEvent["provenance"];
};

export type WavPreviewArtifact = {
  path: string;
  kind: "wav";
  content: string;
  encoding: "base64";
  bytes: number;
  sampleRate: number;
  seconds: number;
  derivedFrom: "score-model";
};

export function createOutputRoutingPlan(
  project: ScoreProject,
  generatedAt = "2026-07-07T08:00:00.000Z",
  deviceName = "WebMIDI External Synth",
  oscHost = "127.0.0.1",
  oscPort = 57120
): OutputRoutingPlan {
  return {
    projectId: project.id,
    generatedAt,
    webMidi: planWebMidiRoutes(project, deviceName),
    osc: planOscRoutes(project, oscHost, oscPort),
    safety: {
      requiresUserGesture: true,
      sendsOnlyWhenEnabled: true,
      noHardwareAccessDuringPlanning: true
    }
  };
}

export function planWebMidiRoutes(project: ScoreProject, deviceName = "WebMIDI External Synth"): WebMidiRoute[] {
  return project.layers.map((layer, index) => ({
    kind: "webmidi",
    layerId: layer.id,
    channel: (index % 16) + 1,
    deviceName,
    muted: layer.muted
  }));
}

export function planOscRoutes(project: ScoreProject, host = "127.0.0.1", port = 57120): OscRoute[] {
  return project.layers.map((layer) => ({
    kind: "osc",
    layerId: layer.id,
    address: `/patternforge/${sanitizeOscSegment(layer.id)}`,
    host,
    port,
    muted: layer.muted
  }));
}

export function recordMidiInputToLayer(
  project: ScoreProject,
  layerId: string,
  captured: CapturedMidiNote[],
  options: MidiInputRecordOptions = {}
): { project: ScoreProject; importedCount: number; layerId: string } {
  const target = project.layers.find((layer) => layer.id === layerId);
  if (!target) {
    throw new Error(`Unknown layer: ${layerId}`);
  }
  const quantizeBeats = options.quantizeBeats ?? "none";
  const notes = captured.map((note, index): NoteEvent => ({
    kind: "note",
    id: note.id ?? `midi-in-${layerId}-${index + 1}`,
    pitch: midiNoteToPitch(note.midiNote),
    startBeat: quantizeBeats === "none" ? round4(note.startBeat) : quantize(note.startBeat, quantizeBeats),
    durationBeats: Math.max(
      quantizeBeats === "none" ? 0.0313 : quantizeBeats,
      quantizeBeats === "none" ? round4(note.durationBeats) : quantize(note.durationBeats, quantizeBeats)
    ),
    velocity: Math.max(0.01, Math.min(1, note.velocity)),
    provenance: options.provenance ?? "human"
  }));
  return {
    project: {
      ...project,
      layers: project.layers.map((layer): ScoreLayer => {
        if (layer.id !== layerId) return layer;
        return { ...layer, events: [...layer.events, ...notes].sort((a, b) => a.startBeat - b.startBeat) };
      })
    },
    importedCount: notes.length,
    layerId
  };
}

export function renderWavPreviewArtifact(project: ScoreProject, seconds = 8, sampleRate = 8000): WavPreviewArtifact {
  const pcm = renderPcm16(project, seconds, sampleRate);
  const wav = wavBytes(pcm, sampleRate);
  return {
    path: "audio/preview.wav",
    kind: "wav",
    content: bytesToBase64(wav),
    encoding: "base64",
    bytes: wav.byteLength,
    sampleRate,
    seconds,
    derivedFrom: "score-model"
  };
}

export function wavFileSummary(bytes: Uint8Array) {
  return {
    riff: bytesToAscii(bytes.slice(0, 4)),
    wave: bytesToAscii(bytes.slice(8, 12)),
    byteLength: bytes.byteLength,
    sampleRate: readUint32LE(bytes, 24),
    bitsPerSample: bytes[34] + (bytes[35] << 8)
  };
}

export function midiNoteToPitch(midiNote: number): string {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const clamped = Math.max(0, Math.min(127, Math.round(midiNote)));
  return `${names[clamped % 12]}${Math.floor(clamped / 12) - 1}`;
}

function sanitizeOscSegment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "layer";
}

function quantize(value: number, resolution: number): number {
  return round4(Math.round(value / resolution) * resolution);
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

function renderPcm16(project: ScoreProject, seconds: number, sampleRate: number): Int16Array {
  const length = Math.max(1, Math.round(seconds * sampleRate));
  const samples = new Float32Array(length);
  const beatSeconds = 60 / project.bpm;
  for (const layer of project.layers) {
    if (layer.muted) continue;
    for (const event of layer.events) {
      if (event.kind !== "note") continue;
      const start = Math.max(0, Math.floor(event.startBeat * beatSeconds * sampleRate));
      const end = Math.min(length, Math.ceil((event.startBeat + event.durationBeats) * beatSeconds * sampleRate));
      const frequency = pitchToFrequency(event.pitch);
      for (let i = start; i < end; i += 1) {
        const t = (i - start) / sampleRate;
        const envelope = Math.min(1, Math.max(0, (end - i) / Math.max(1, end - start)) * 4);
        samples[i] += Math.sin(2 * Math.PI * frequency * t) * event.velocity * 0.12 * Math.min(1, envelope);
      }
    }
  }
  return Int16Array.from(samples, (sample) => Math.max(-32767, Math.min(32767, Math.round(sample * 32767))));
}

function pitchToFrequency(pitch: string): number {
  const match = pitch.match(/^([A-G])(#|b)?(-?\d+)$/);
  if (!match) return 440;
  const semitone: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  const midi = (Number(match[3]) + 1) * 12 + semitone[match[1]] + accidental;
  return 440 * 2 ** ((midi - 69) / 12);
}

function wavBytes(samples: Int16Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  writeAscii(bytes, 0, "RIFF");
  writeUint32LE(bytes, 4, 36 + dataBytes);
  writeAscii(bytes, 8, "WAVE");
  writeAscii(bytes, 12, "fmt ");
  writeUint32LE(bytes, 16, 16);
  writeUint16LE(bytes, 20, 1);
  writeUint16LE(bytes, 22, 1);
  writeUint32LE(bytes, 24, sampleRate);
  writeUint32LE(bytes, 28, sampleRate * 2);
  writeUint16LE(bytes, 32, 2);
  writeUint16LE(bytes, 34, 16);
  writeAscii(bytes, 36, "data");
  writeUint32LE(bytes, 40, dataBytes);
  let offset = 44;
  for (const sample of samples) {
    writeUint16LE(bytes, offset, sample < 0 ? sample + 65536 : sample);
    offset += 2;
  }
  return bytes;
}

function writeAscii(bytes: Uint8Array, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) bytes[offset + i] = value.charCodeAt(i);
}

function bytesToAscii(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
}

function writeUint16LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >> 8) & 0xff;
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >> 8) & 0xff;
  bytes[offset + 2] = (value >> 16) & 0xff;
  bytes[offset + 3] = (value >> 24) & 0xff;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
