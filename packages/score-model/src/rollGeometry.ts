import type { ScoreProject } from "./index";

export type RollTimeline = {
  startBeat: number;
  endBeat: number;
  beatCount: number;
  pixelsPerBeat: number;
  widthPx: number;
  minNoteWidthPx: number;
};

export type RollNoteGeometry = {
  leftPx: number;
  widthPx: number;
  topPct: number;
  heightPx: number;
};

export function projectBeatExtent(project: ScoreProject, paddingBeats = 4): number {
  const sectionEnd = project.sections.reduce((max, section) => Math.max(max, section.endBeat), 0);
  const eventEnd = project.layers.reduce((max, layer) => Math.max(max, ...layer.events.map((event) => event.startBeat + event.durationBeats), 0), 0);
  return Math.max(16, Math.ceil(Math.max(sectionEnd, eventEnd) + paddingBeats));
}

export function createRollTimeline(project: ScoreProject, pixelsPerBeat = 32): RollTimeline {
  const endBeat = projectBeatExtent(project);
  const safePixelsPerBeat = Math.min(96, Math.max(12, Math.round(pixelsPerBeat)));
  return {
    startBeat: 0,
    endBeat,
    beatCount: endBeat,
    pixelsPerBeat: safePixelsPerBeat,
    widthPx: Math.max(640, endBeat * safePixelsPerBeat),
    minNoteWidthPx: 7
  };
}

export function rollNoteGeometry(note: { xBeat: number; widthBeats: number; pitch: string }, lanes: string[], timeline: RollTimeline): RollNoteGeometry {
  const laneIndex = Math.max(0, lanes.indexOf(note.pitch));
  const laneCount = Math.max(1, lanes.length);
  return {
    leftPx: Math.max(0, (note.xBeat - timeline.startBeat) * timeline.pixelsPerBeat),
    widthPx: Math.max(timeline.minNoteWidthPx, note.widthBeats * timeline.pixelsPerBeat),
    topPct: laneIndex * (100 / laneCount),
    heightPx: 24
  };
}

export function clientXToBeat(clientX: number, rectLeft: number, scrollLeft: number, timeline: RollTimeline, resolution = 0.25): number {
  const raw = timeline.startBeat + (clientX - rectLeft + scrollLeft) / timeline.pixelsPerBeat;
  return snapBeatToTimeline(raw, timeline, resolution);
}

export function deltaClientXToBeats(deltaClientX: number, timeline: RollTimeline): number {
  return deltaClientX / timeline.pixelsPerBeat;
}

export function snapBeatToTimeline(value: number, timeline: RollTimeline, resolution = 0.25): number {
  const snapped = Math.round(value / resolution) * resolution;
  return Number(Math.min(Math.max(timeline.startBeat, timeline.endBeat - resolution), Math.max(timeline.startBeat, snapped)).toFixed(4));
}

export function rulerBeats(timeline: RollTimeline, stepBeats = 4): number[] {
  const beats: number[] = [];
  for (let beat = timeline.startBeat; beat <= timeline.endBeat; beat += stepBeats) beats.push(beat);
  return beats;
}
