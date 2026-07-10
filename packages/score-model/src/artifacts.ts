import type { ChordEvent, NoteEvent, ScoreEvent, ScoreLayer, ScoreProject } from "./index";
import { renderWavPreviewArtifact } from "./routing";

export type ProjectArtifact = {
  path: string;
  kind: "project-json" | "pattern-code" | "midi-text" | "midi" | "musicxml" | "wav" | "manifest";
  content: string;
  encoding?: "utf-8" | "base64";
  bytes?: number;
  derivedFrom: "score-model";
  layerId?: string;
};

export type ArtifactManifest = {
  projectId: string;
  title: string;
  generatedAt: string;
  files: Array<{
    path: string;
    kind: ProjectArtifact["kind"];
    layerId?: string;
    bytes: number;
  }>;
};

export type PitchView = "concert" | "written-bb";

export type NotationAnchor = {
  id: string;
  layerId: string;
  eventId: string;
  kind: ScoreEvent["kind"];
  partId: string;
  measureNumber: number;
  beat: number;
  label: string;
  pitchView: PitchView;
};

export type NotationEditPatch = Partial<Pick<NoteEvent, "pitch" | "startBeat" | "durationBeats" | "velocity">>;

export type NotationEditResult = {
  project: ScoreProject;
  selection?: { layerId: string; eventId: string };
  changed: boolean;
  reason?: "anchor-not-found" | "chord-anchor" | "locked-layer";
};

export function exportProjectArtifacts(
  project: ScoreProject,
  generatedAt = "2026-07-07T08:00:00.000Z"
): { manifest: ArtifactManifest; artifacts: ProjectArtifact[] } {
  const artifacts: ProjectArtifact[] = [
    {
      path: "project.json",
      kind: "project-json",
      content: JSON.stringify(project, null, 2),
      derivedFrom: "score-model"
    },
    ...project.layers.flatMap((layer) => [
      {
        path: `layers/${layer.id}.pattern.txt`,
        kind: "pattern-code" as const,
        content: layerToPatternText(layer),
        derivedFrom: "score-model" as const,
        layerId: layer.id
      },
      {
        path: `midi/${layer.id}.mid.txt`,
        kind: "midi-text" as const,
        content: layerToMidiText(project, layer),
        derivedFrom: "score-model" as const,
        layerId: layer.id
      },
      {
        path: `midi/${layer.id}.mid`,
        kind: "midi" as const,
        content: bytesToBase64(layerToMidiFile(project, layer)),
        encoding: "base64" as const,
        bytes: layerToMidiFile(project, layer).byteLength,
        derivedFrom: "score-model" as const,
        layerId: layer.id
      }
    ]),
    {
      path: "score.mid",
      kind: "midi",
      content: bytesToBase64(projectToMidiFile(project)),
      encoding: "base64",
      bytes: projectToMidiFile(project).byteLength,
      derivedFrom: "score-model"
    },
    {
      path: "score.musicxml",
      kind: "musicxml",
      content: projectToMusicXml(project),
      derivedFrom: "score-model"
    },
    renderWavPreviewArtifact(project)
  ];
  const manifest: ArtifactManifest = {
    projectId: project.id,
    title: project.title,
    generatedAt,
    files: artifacts.map((artifact) => ({
      path: artifact.path,
      kind: artifact.kind,
      layerId: artifact.layerId,
      bytes: artifact.bytes ?? artifact.content.length
    }))
  };
  artifacts.push({
    path: "manifest.json",
    kind: "manifest",
    content: JSON.stringify(manifest, null, 2),
    derivedFrom: "score-model"
  });
  return { manifest, artifacts };
}

export function layerToPatternText(layer: ScoreLayer): string {
  return [
    `# ${layer.name}`,
    `engine=${layer.engine}`,
    `locked=${layer.locked}`,
    ...layer.events.map((event) => eventToPatternLine(event))
  ].join("\n");
}

export function layerToMidiText(project: ScoreProject, layer: ScoreLayer): string {
  const rows = [
    "project_id,layer_id,event_id,pitch,midi_note,start_tick,duration_tick,velocity,provenance"
  ];
  for (const event of layer.events) {
    if (event.kind !== "note") continue;
    rows.push(
      [
        project.id,
        layer.id,
        event.id,
        event.pitch,
        pitchToMidi(event.pitch),
        beatsToTicks(event.startBeat),
        beatsToTicks(event.durationBeats),
        Math.round(event.velocity * 127),
        event.provenance
      ].join(",")
    );
  }
  return rows.join("\n");
}

export function projectToMidiFile(project: ScoreProject): Uint8Array {
  const tracks = project.layers;
  return makeMidiFile(
    tracks.map((layer, index) => layerToMidiTrack(project, layer, index)),
    tracks.length > 1 ? 1 : 0
  );
}

export function layerToMidiFile(project: ScoreProject, layer: ScoreLayer): Uint8Array {
  return makeMidiFile([layerToMidiTrack(project, layer, 0)], 0);
}

export function midiFileSummary(bytes: Uint8Array) {
  const text = bytesToAscii(bytes);
  const trackCount = readUint16(bytes, 10);
  const division = readUint16(bytes, 12);
  return {
    header: text.slice(0, 4),
    format: readUint16(bytes, 8),
    trackCount,
    ticksPerQuarter: division,
    hasTrackChunk: text.includes("MTrk"),
    byteLength: bytes.byteLength
  };
}

export type MusicXmlWindow = { startMeasure?: number; measureCount?: number };

export function projectToMusicXml(project: ScoreProject, pitchView: PitchView = "concert", window: MusicXmlWindow = {}): string {
  const notes = project.layers.flatMap((layer) =>
    layer.events
      .filter((event): event is NoteEvent => event.kind === "note")
      .map((event) => ({ ...event, layerId: layer.id }))
  );
  const totalMeasures = projectMeasureCount(project);
  const startMeasure = Math.min(totalMeasures, Math.max(1, Math.floor(window.startMeasure ?? 1)));
  const measureCount = Math.max(1, Math.floor(window.measureCount ?? totalMeasures));
  const endMeasure = Math.min(totalMeasures, startMeasure + measureCount - 1);
  const body = pianoPartToMusicXml(project, notes, pitchView, startMeasure, endMeasure);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<score-partwise version="4.0">',
    `<work><work-title>${xmlEscape(project.title)}</work-title></work>`,
    `<identification><miscellaneous><miscellaneous-field name="source">PatternForge score model</miscellaneous-field><miscellaneous-field name="pitch-view">${pitchView}</miscellaneous-field><miscellaneous-field name="profile">piano-grand-staff</miscellaneous-field><miscellaneous-field name="measure-range">${startMeasure}-${endMeasure} of ${totalMeasures}</miscellaneous-field></miscellaneous></identification>`,
    '<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>1</midi-program></midi-instrument></score-part></part-list>',
    body,
    '</score-partwise>'
  ].join("");
}

type PianoXmlNote = NoteEvent & { layerId: string };
type TimedXmlItem = { start: number; duration: number; notes: PianoXmlNote[]; rest?: boolean };

function pianoPartToMusicXml(project: ScoreProject, notes: PianoXmlNote[], pitchView: PitchView, startMeasure: number, endMeasure: number): string {
  const measures: string[] = [];
  for (let measure = startMeasure; measure <= endMeasure; measure += 1) {
    const measureStart = (measure - 1) * 4;
    const measureEnd = measureStart + 4;
    const treble = measureVoiceItems(notes, measureStart, measureEnd, 60);
    const bass = measureVoiceItems(notes, measureStart, measureEnd, -Infinity, 59);
    measures.push([
      `<measure number="${measure}">`,
      measure === startMeasure ? measureAttributes(project) : '',
      voiceItemsToXml(treble, pitchView, 1, 1),
      '<backup><duration>16</duration></backup>',
      voiceItemsToXml(bass, pitchView, 2, 2),
      '</measure>'
    ].join(''));
  }
  return `<part id="P1">${measures.join('')}</part>`;
}

function measureAttributes(project: ScoreProject): string {
  return [
    '<attributes>',
    '<divisions>4</divisions>',
    `<key><fifths>${keyToFifths(project.key)}</fifths></key>`,
    '<time><beats>4</beats><beat-type>4</beat-type></time>',
    '<staves>2</staves>',
    '<clef number="1"><sign>G</sign><line>2</line></clef>',
    '<clef number="2"><sign>F</sign><line>4</line></clef>',
    '</attributes>'
  ].join('');
}

function measureVoiceItems(notes: PianoXmlNote[], measureStart: number, measureEnd: number, lowMidi: number, highMidi = Infinity): TimedXmlItem[] {
  const active = notes
    .map((note) => {
      const midi = pitchToMidi(note.pitch);
      if (midi < lowMidi || midi > highMidi) return undefined;
      const start = Math.max(note.startBeat, measureStart);
      const end = Math.min(note.startBeat + note.durationBeats, measureEnd);
      if (end <= measureStart || start >= measureEnd || end <= start) return undefined;
      return { note, start: quantizeBeat(start - measureStart), end: quantizeBeat(end - measureStart) };
    })
    .filter((item): item is { note: PianoXmlNote; start: number; end: number } => Boolean(item))
    .sort((a, b) => a.start - b.start || a.end - b.end || pitchToMidi(a.note.pitch) - pitchToMidi(b.note.pitch));
  const grouped = new Map<string, PianoXmlNote[]>();
  for (const item of active) {
    const duration = Math.max(0.25, quantizeBeat(item.end - item.start));
    const key = `${item.start}:${duration}`;
    grouped.set(key, [...(grouped.get(key) ?? []), item.note]);
  }
  const events = [...grouped.entries()].map(([key, groupedNotes]) => {
    const [start, duration] = key.split(':').map(Number);
    return { start, duration, notes: groupedNotes } satisfies TimedXmlItem;
  }).sort((a, b) => a.start - b.start || a.duration - b.duration);
  const items: TimedXmlItem[] = [];
  let cursor = 0;
  for (const event of events) {
    if (event.start > cursor) items.push({ start: cursor, duration: quantizeBeat(event.start - cursor), notes: [], rest: true });
    if (event.start < cursor) continue;
    items.push(event);
    cursor = Math.min(4, quantizeBeat(event.start + event.duration));
  }
  if (cursor < 4) items.push({ start: cursor, duration: quantizeBeat(4 - cursor), notes: [], rest: true });
  return items.length ? items : [{ start: 0, duration: 4, notes: [], rest: true }];
}

function voiceItemsToXml(items: TimedXmlItem[], pitchView: PitchView, voice: number, staff: number): string {
  return items.map((item) => item.rest ? restToMusicXml(item.duration, voice, staff) : chordGroupToMusicXml(item, pitchView, voice, staff)).join('');
}

function chordGroupToMusicXml(item: TimedXmlItem, pitchView: PitchView, voice: number, staff: number): string {
  return item.notes.map((note, index) => noteToMusicXml(note, pitchView, voice, staff, index > 0, item.duration)).join('');
}

function noteToMusicXml(event: NoteEvent, pitchView: PitchView, voice = 1, staff = 1, chordTone = false, durationBeats = event.durationBeats): string {
  const parsed = parsePitch(transposePitchForView(event.pitch, pitchView));
  return [
    '<note>',
    chordTone ? '<chord/>' : '',
    '<pitch>',
    `<step>${parsed.step}</step>`,
    parsed.alter === 0 ? '' : `<alter>${parsed.alter}</alter>`,
    `<octave>${parsed.octave}</octave>`,
    '</pitch>',
    `<duration>${beatsToDivisions(durationBeats)}</duration>`,
    `<voice>${voice}</voice>`,
    `<type>${durationType(durationBeats)}</type>`,
    `<staff>${staff}</staff>`,
    '</note>'
  ].join('');
}

function restToMusicXml(durationBeats: number, voice: number, staff: number): string {
  return `<note><rest/><duration>${beatsToDivisions(durationBeats)}</duration><voice>${voice}</voice><type>${durationType(durationBeats)}</type><staff>${staff}</staff></note>`;
}

function projectMeasureCount(project: ScoreProject): number {
  const sectionEnd = project.sections.reduce((max, section) => Math.max(max, section.endBeat), 0);
  const eventEnd = project.layers.reduce((max, layer) => Math.max(max, ...layer.events.map((event) => event.startBeat + event.durationBeats), 0), 0);
  return Math.max(1, Math.ceil(Math.max(sectionEnd, eventEnd) / 4));
}

function quantizeBeat(value: number): number {
  return Number((Math.round(value * 4) / 4).toFixed(4));
}

function keyToFifths(key: string): number {
  const normalized = key.toLowerCase().replace(/\s+(minor|major)$/u, '');
  const map: Record<string, number> = { cb: -7, gb: -6, db: -5, ab: -4, eb: -3, bb: -2, f: -1, c: 0, g: 1, d: 2, a: 3, e: 4, b: 5, 'f#': 6, 'c#': 7 };
  return map[normalized] ?? 0;
}

function eventToPatternLine(event: ScoreEvent): string {
  if (event.kind === "note") {
    return `note ${event.id} ${event.pitch} ${event.startBeat} ${event.durationBeats} ${event.velocity.toFixed(2)} ${event.provenance}`;
  }
  return `chord ${event.id} ${event.symbol} ${event.startBeat} ${event.durationBeats} ${event.provenance}`;
}

function pitchToMidi(pitch: string): number {
  const parsed = parsePitch(pitch);
  const semitone: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return (parsed.octave + 1) * 12 + semitone[parsed.step] + parsed.alter;
}

function layerToMidiTrack(project: ScoreProject, layer: ScoreLayer, channelIndex: number): Uint8Array {
  const events: Array<{ tick: number; order: number; bytes: number[] }> = [
    { tick: 0, order: 0, bytes: [0xff, 0x03, ...textMetaBytes(layer.name)] },
    { tick: 0, order: 1, bytes: [0xff, 0x51, 0x03, ...tempoBytes(project.bpm)] }
  ];
  const channel = Math.max(0, Math.min(15, channelIndex % 16));
  for (const event of layer.events) {
    if (event.kind !== "note") continue;
    const startTick = beatsToTicks(event.startBeat);
    const endTick = beatsToTicks(event.startBeat + event.durationBeats);
    const noteNumber = pitchToMidi(event.pitch);
    const velocity = Math.max(1, Math.min(127, Math.round(event.velocity * 127)));
    events.push({ tick: startTick, order: 2, bytes: [0x90 + channel, noteNumber, velocity] });
    events.push({ tick: Math.max(startTick + 1, endTick), order: 1, bytes: [0x80 + channel, noteNumber, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let previousTick = 0;
  for (const event of events) {
    body.push(...writeVariableLength(event.tick - previousTick), ...event.bytes);
    previousTick = event.tick;
  }
  body.push(0x00, 0xff, 0x2f, 0x00);
  return chunk("MTrk", body);
}

function makeMidiFile(tracks: Uint8Array[], format: 0 | 1): Uint8Array {
  const header = chunk("MThd", [0x00, format, 0x00, tracks.length, 0x01, 0xe0]);
  return concatBytes([header, ...tracks]);
}

function chunk(name: "MThd" | "MTrk", body: number[] | Uint8Array): Uint8Array {
  const bodyBytes = body instanceof Uint8Array ? body : Uint8Array.from(body);
  const bytes = new Uint8Array(8 + bodyBytes.byteLength);
  for (let index = 0; index < name.length; index += 1) {
    bytes[index] = name.charCodeAt(index);
  }
  writeUint32(bytes, 4, bodyBytes.byteLength);
  bytes.set(bodyBytes, 8);
  return bytes;
}

function writeVariableLength(value: number): number[] {
  let buffer = value & 0x7f;
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  const bytes: number[] = [];
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) {
      buffer >>= 8;
    } else {
      break;
    }
  }
  return bytes;
}

function tempoBytes(bpm: number): number[] {
  const microsPerQuarter = Math.round(60_000_000 / Math.max(1, bpm));
  return [(microsPerQuarter >> 16) & 0xff, (microsPerQuarter >> 8) & 0xff, microsPerQuarter & 0xff];
}

function textMetaBytes(value: string): number[] {
  const text = [...value].map((char) => char.charCodeAt(0) & 0x7f);
  return [...writeVariableLength(text.length), ...text];
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, item) => sum + item.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const item of chunks) {
    merged.set(item, offset);
    offset += item.byteLength;
  }
  return merged;
}

function writeUint32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >> 24) & 0xff;
  bytes[offset + 1] = (value >> 16) & 0xff;
  bytes[offset + 2] = (value >> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) + bytes[offset + 1];
}

function bytesToAscii(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
}

export function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    output += alphabet[a >> 2];
    output += alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)];
    output += index + 1 < bytes.length ? alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)] : "=";
    output += index + 2 < bytes.length ? alphabet[(c ?? 0) & 63] : "=";
  }
  return output;
}

export function transposePitchForView(pitch: string, pitchView: PitchView): string {
  if (pitchView === "concert") {
    return pitch;
  }
  return midiToPitch(pitchToMidi(pitch) + 2);
}

export function concertPitchFromView(pitch: string, pitchView: PitchView): string {
  if (pitchView === "concert") {
    return pitch;
  }
  return midiToPitch(pitchToMidi(pitch) - 2);
}

export function projectToNotationSummary(project: ScoreProject, pitchView: PitchView = "concert", window: MusicXmlWindow = {}) {
  const anchors = createNotationAnchors(project, pitchView);
  const noteCount = project.layers.reduce(
    (sum, layer) => sum + layer.events.filter((event) => event.kind === "note").length,
    0
  );
  const measureCount = projectMeasureCount(project);
  const startMeasure = Math.min(measureCount, Math.max(1, Math.floor(window.startMeasure ?? 1)));
  const visibleMeasureCount = Math.max(1, Math.min(measureCount - startMeasure + 1, Math.floor(window.measureCount ?? measureCount)));
  return {
    projectId: project.id,
    title: project.title,
    pitchView,
    transposition: pitchView === "written-bb" ? "concert pitch written up a major second" : "concert pitch",
    profile: "piano-grand-staff",
    noteCount,
    anchorCount: anchors.length,
    measureCount,
    visibleMeasureRange: [startMeasure, startMeasure + visibleMeasureCount - 1] as [number, number],
    musicXmlBytes: projectToMusicXml(project, pitchView, { startMeasure, measureCount: visibleMeasureCount }).length,
  };
}

export function createNotationAnchors(project: ScoreProject, pitchView: PitchView = "concert"): NotationAnchor[] {
  return project.layers.flatMap((layer) =>
    layer.events.filter((event): event is NoteEvent => event.kind === "note").map((event) => ({
      id: `notation-${layer.id}-${event.id}`,
      layerId: layer.id,
      eventId: event.id,
      kind: event.kind,
      partId: "P1",
      measureNumber: Math.floor(event.startBeat / 4) + 1,
      beat: event.startBeat,
      label: transposePitchForView(event.pitch, pitchView),
      pitchView
    }))
  );
}

export function selectNotationAnchor(
  project: ScoreProject,
  anchorId: string,
  pitchView: PitchView = "concert"
): { layerId: string; eventId: string } | undefined {
  const anchor = createNotationAnchors(project, pitchView).find((item) => item.id === anchorId);
  return anchor ? { layerId: anchor.layerId, eventId: anchor.eventId } : undefined;
}

export function applyNotationEdit(
  project: ScoreProject,
  anchorId: string,
  patch: NotationEditPatch,
  pitchView: PitchView = "concert"
): NotationEditResult {
  const anchor = createNotationAnchors(project, pitchView).find((item) => item.id === anchorId);
  if (!anchor) {
    return { project, changed: false, reason: "anchor-not-found" };
  }
  if (anchor.kind !== "note") {
    return { project, selection: { layerId: anchor.layerId, eventId: anchor.eventId }, changed: false, reason: "chord-anchor" };
  }
  const targetLayer = project.layers.find((layer) => layer.id === anchor.layerId);
  if (!targetLayer) {
    return { project, changed: false, reason: "anchor-not-found" };
  }
  if (targetLayer.locked) {
    return { project, selection: { layerId: anchor.layerId, eventId: anchor.eventId }, changed: false, reason: "locked-layer" };
  }
  const nextPitch = patch.pitch ? concertPitchFromView(patch.pitch, pitchView) : undefined;
  const nextProject: ScoreProject = {
    ...project,
    layers: project.layers.map((layer) => {
      if (layer.id !== anchor.layerId) return layer;
      return {
        ...layer,
        events: layer.events
          .map((event) => {
            if (event.kind !== "note" || event.id !== anchor.eventId) return event;
            return {
              ...event,
              ...patch,
              pitch: nextPitch ?? event.pitch,
              startBeat: Math.max(0, patch.startBeat ?? event.startBeat),
              durationBeats: Math.max(0.125, patch.durationBeats ?? event.durationBeats),
              velocity: Math.min(1, Math.max(0.05, patch.velocity ?? event.velocity)),
              provenance: event.provenance === "human" ? "human" : "ai-edited"
            } satisfies NoteEvent;
          })
          .sort((a, b) => a.startBeat - b.startBeat)
      };
    })
  };
  return {
    project: nextProject,
    selection: { layerId: anchor.layerId, eventId: anchor.eventId },
    changed: true
  };
}

function parsePitch(pitch: string): { step: string; alter: number; octave: number } {
  const match = pitch.match(/^([A-G])([#b]?)(-?\d+)$/);
  if (!match) {
    throw new Error(`Invalid pitch: ${pitch}`);
  }
  return {
    step: match[1],
    alter: match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0,
    octave: Number(match[3])
  };
}

function midiToPitch(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const pitchClass = ((midi % 12) + 12) % 12;
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return `${names[pitchClass]}${octave}`;
}

function beatsToTicks(beats: number): number {
  return Math.round(beats * 480);
}

function beatsToDivisions(beats: number): number {
  return Math.max(1, Math.round(beats * 4));
}

function durationType(beats: number): string {
  if (beats >= 4) return "whole";
  if (beats >= 2) return "half";
  if (beats >= 1) return "quarter";
  if (beats >= 0.5) return "eighth";
  return "16th";
}

function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
