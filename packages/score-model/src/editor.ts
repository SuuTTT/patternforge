import type { NoteEvent, ScoreLayer, ScoreProject } from "./index";

export type NoteSelection = {
  layerId: string;
  eventId: string;
};

export type SnapResolution = 1 | 0.5 | 0.25 | 0.125;


export type BeatPitchRange = {
  startBeat: number;
  endBeat: number;
  lowPitch: string;
  highPitch: string;
};

export type LoopRegion = {
  id: string;
  startBeat: number;
  endBeat: number;
};

export type VelocityLanePoint = {
  layerId: string;
  eventId: string;
  beat: number;
  velocity: number;
};

export type AutomationParameter = "velocity" | "density" | "swing" | "humanize";

export type AutomationPoint = {
  beat: number;
  value: number;
};

export type AutomationLane = {
  id: string;
  layerId: string;
  parameter: AutomationParameter;
  points: AutomationPoint[];
};

export type AutomationRecording = {
  lane: AutomationLane;
  addedPointCount: number;
  replacedPointCount: number;
  startBeat: number;
  endBeat: number;
};

export type LoopPlaybackTake = {
  id: string;
  loopId: string;
  targetLayerId: string;
  sourceLayerIds: string[];
  eventIds: string[];
  durationBeats: number;
  overdubMode: "merge" | "replace";
};

export function selectNotesInRange(project: ScoreProject, range: BeatPitchRange): NoteSelection[] {
  const low = pitchToMidi(range.lowPitch);
  const high = pitchToMidi(range.highPitch);
  const minPitch = Math.min(low, high);
  const maxPitch = Math.max(low, high);
  const start = Math.min(range.startBeat, range.endBeat);
  const end = Math.max(range.startBeat, range.endBeat);
  const selections: NoteSelection[] = [];
  for (const layer of project.layers) {
    for (const event of layer.events) {
      if (event.kind !== "note") continue;
      const eventStart = event.startBeat;
      const eventEnd = event.startBeat + event.durationBeats;
      const midi = pitchToMidi(event.pitch);
      if (eventEnd > start && eventStart < end && midi >= minPitch && midi <= maxPitch) {
        selections.push({ layerId: layer.id, eventId: event.id });
      }
    }
  }
  return selections;
}

export function createLoopRegion(startBeat: number, endBeat: number, resolution: SnapResolution = 0.25): LoopRegion {
  const start = quantize(Math.min(startBeat, endBeat), resolution);
  const end = quantize(Math.max(startBeat, endBeat), resolution);
  return {
    id: `loop-${start}-${end}`,
    startBeat: Math.max(0, start),
    endBeat: Math.max(start + resolution, end)
  };
}

export function cropProjectToLoop(project: ScoreProject, loop: LoopRegion): ScoreProject {
  return {
    ...project,
    sections: [{ id: loop.id, name: "Loop", startBeat: loop.startBeat, endBeat: loop.endBeat }],
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events.filter((event) => event.startBeat < loop.endBeat && event.startBeat + event.durationBeats > loop.startBeat)
    }))
  };
}

export type NotePatch = Partial<Pick<NoteEvent, "pitch" | "startBeat" | "durationBeats" | "velocity">> & {
  layerId?: string;
};

export function updateSelectedNote(project: ScoreProject, selection: NoteSelection, patch: NotePatch): ScoreProject {
  const target = findNote(project, selection);
  if (!target) return project;
  const nextEvent: NoteEvent = {
    ...target.event,
    ...patch,
    startBeat: Math.max(0, patch.startBeat ?? target.event.startBeat),
    durationBeats: Math.max(0.125, patch.durationBeats ?? target.event.durationBeats),
    velocity: Math.min(1, Math.max(0.05, patch.velocity ?? target.event.velocity)),
    provenance: target.event.provenance === "human" ? "human" : "ai-edited"
  };
  const nextLayerId = patch.layerId ?? target.layer.id;
  return {
    ...project,
    layers: project.layers.map((layer) => {
      const withoutTarget =
        layer.id === selection.layerId
          ? layer.events.filter((event) => !(event.kind === "note" && event.id === selection.eventId))
          : layer.events;
      if (layer.id !== nextLayerId) {
        return layer.id === selection.layerId ? { ...layer, events: withoutTarget } : layer;
      }
      return { ...layer, events: [...withoutTarget, nextEvent].sort(byStartBeat) };
    })
  };
}

export function deleteSelectedNotes(project: ScoreProject, selections: NoteSelection[]): ScoreProject {
  const selected = selectionKeySet(selections);
  return {
    ...project,
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events.filter((event) => !selected.has(selectionKey(layer.id, event.id)))
    }))
  };
}

export function duplicateSelectedNotes(
  project: ScoreProject,
  selections: NoteSelection[],
  offsetBeats = 1,
  idSuffix = "copy"
): { project: ScoreProject; selections: NoteSelection[] } {
  const selected = selectionKeySet(selections);
  const nextSelections: NoteSelection[] = [];
  const nextProject = {
    ...project,
    layers: project.layers.map((layer) => {
      const existing = new Set(layer.events.map((event) => event.id));
      const copies = layer.events
        .filter((event): event is NoteEvent => event.kind === "note" && selected.has(selectionKey(layer.id, event.id)))
        .map((event, index) => {
          const copy: NoteEvent = {
            ...event,
            id: uniqueCopyId(existing, event.id, idSuffix, index),
            startBeat: Number(Math.max(0, event.startBeat + offsetBeats).toFixed(4)),
            provenance: event.provenance === "human" ? "human" : "ai-edited"
          };
          nextSelections.push({ layerId: layer.id, eventId: copy.id });
          return copy;
        });
      return { ...layer, events: [...layer.events, ...copies].sort(byStartBeat) };
    })
  };
  return { project: nextProject, selections: nextSelections };
}

export function quantizeSelectedNotes(
  project: ScoreProject,
  selections: NoteSelection[],
  resolution: SnapResolution
): ScoreProject {
  const selected = selectionKeySet(selections);
  return {
    ...project,
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events
        .map((event) => {
          if (event.kind !== "note" || !selected.has(selectionKey(layer.id, event.id))) return event;
          return {
            ...event,
            startBeat: quantize(event.startBeat, resolution),
            durationBeats: Math.max(resolution, quantize(event.durationBeats, resolution)),
            provenance: event.provenance === "human" ? "human" : "ai-edited"
          } satisfies NoteEvent;
        })
        .sort(byStartBeat)
    }))
  };
}

export function velocityLaneForSelection(project: ScoreProject, selections: NoteSelection[]): VelocityLanePoint[] {
  const selected = selectionKeySet(selections);
  return project.layers
    .flatMap((layer) =>
      layer.events
        .filter((event): event is NoteEvent => event.kind === "note" && selected.has(selectionKey(layer.id, event.id)))
        .map((event) => ({
          layerId: layer.id,
          eventId: event.id,
          beat: event.startBeat,
          velocity: event.velocity
        }))
    )
    .sort((a, b) => a.beat - b.beat || a.layerId.localeCompare(b.layerId) || a.eventId.localeCompare(b.eventId));
}

export function applyVelocityRamp(
  project: ScoreProject,
  selections: NoteSelection[],
  startVelocity: number,
  endVelocity: number
): ScoreProject {
  const selected = selectionKeySet(selections);
  const lane = velocityLaneForSelection(project, selections);
  const firstBeat = lane.at(0)?.beat ?? 0;
  const lastBeat = lane.at(-1)?.beat ?? firstBeat;
  const span = Math.max(0.0001, lastBeat - firstBeat);
  return {
    ...project,
    layers: project.layers.map((layer) => ({
      ...layer,
      events: layer.events.map((event) => {
        if (event.kind !== "note" || !selected.has(selectionKey(layer.id, event.id))) return event;
        const phase = (event.startBeat - firstBeat) / span;
        const velocity = clamp(startVelocity + (endVelocity - startVelocity) * phase, 0.05, 1);
        return {
          ...event,
          velocity: Number(velocity.toFixed(3)),
          provenance: event.provenance === "human" ? "human" : "ai-edited"
        } satisfies NoteEvent;
      })
    }))
  };
}

export function createAutomationLane(
  layerId: string,
  parameter: AutomationParameter,
  points: AutomationPoint[],
  resolution: SnapResolution = 0.25
): AutomationLane {
  const normalized = points
    .map((point) => ({
      beat: Math.max(0, quantize(point.beat, resolution)),
      value: Number(clamp(point.value, 0, 1).toFixed(3))
    }))
    .sort((a, b) => a.beat - b.beat);
  return {
    id: `automation-${layerId}-${parameter}`,
    layerId,
    parameter,
    points: normalized
  };
}

export function automationValueAt(lane: AutomationLane, beat: number): number {
  if (lane.points.length === 0) return 0;
  if (beat <= lane.points[0].beat) return lane.points[0].value;
  const last = lane.points.at(-1);
  if (!last || beat >= last.beat) return last?.value ?? 0;
  const nextIndex = lane.points.findIndex((point) => point.beat >= beat);
  const next = lane.points[nextIndex];
  const previous = lane.points[Math.max(0, nextIndex - 1)];
  const span = Math.max(0.0001, next.beat - previous.beat);
  const phase = (beat - previous.beat) / span;
  return Number((previous.value + (next.value - previous.value) * phase).toFixed(3));
}

export function recordAutomationGesture(
  lane: AutomationLane,
  points: AutomationPoint[],
  options: {
    resolution?: SnapResolution;
    replaceStartBeat?: number;
    replaceEndBeat?: number;
  } = {}
): AutomationRecording {
  const resolution = options.resolution ?? 0.25;
  const recorded = createAutomationLane(lane.layerId, lane.parameter, points, resolution);
  const gestureStart = options.replaceStartBeat ?? recorded.points.at(0)?.beat ?? 0;
  const gestureEnd = options.replaceEndBeat ?? recorded.points.at(-1)?.beat ?? gestureStart;
  const start = Math.min(gestureStart, gestureEnd);
  const end = Math.max(gestureStart, gestureEnd);
  const preserved = lane.points.filter((point) => point.beat < start || point.beat > end);
  const replacedPointCount = lane.points.length - preserved.length;
  const merged = createAutomationLane(lane.layerId, lane.parameter, [...preserved, ...recorded.points], resolution);
  return {
    lane: merged,
    addedPointCount: recorded.points.length,
    replacedPointCount,
    startBeat: start,
    endBeat: end
  };
}

export function recordLoopPlaybackTake(
  project: ScoreProject,
  loop: LoopRegion,
  targetLayerId: string,
  options: {
    takeId?: string;
    sourceLayerIds?: string[];
    overdubMode?: "merge" | "replace";
  } = {}
): { project: ScoreProject; take: LoopPlaybackTake; selections: NoteSelection[] } {
  const takeId = options.takeId ?? `take-${loop.id}`;
  const overdubMode = options.overdubMode ?? "replace";
  const sourceLayerIds =
    options.sourceLayerIds ?? project.layers.filter((layer) => layer.id !== targetLayerId && !layer.muted).map((layer) => layer.id);
  const sourceSet = new Set(sourceLayerIds);
  const copiedEvents: NoteEvent[] = [];
  for (const layer of project.layers) {
    if (!sourceSet.has(layer.id)) continue;
    for (const event of layer.events) {
      if (event.kind !== "note") continue;
      const clipped = clipNoteToLoop(event, loop);
      if (!clipped) continue;
      copiedEvents.push({
        ...clipped,
        id: `${takeId}-${layer.id}-${event.id}`,
        provenance: event.provenance === "human" ? "human" : "ai-edited"
      });
    }
  }
  const sortedCopiedEvents = [...copiedEvents].sort(byStartBeat);
  const selections = sortedCopiedEvents.map((event) => ({ layerId: targetLayerId, eventId: event.id }));
  const targetLayer = project.layers.find((layer) => layer.id === targetLayerId);
  const nextTarget: ScoreLayer = targetLayer ?? {
    id: targetLayerId,
    name: "Loop Take",
    engine: "strudel",
    muted: false,
    solo: false,
    locked: false,
    events: []
  };
  const replaceFiltered = overdubMode === "replace"
    ? nextTarget.events.filter((event) => event.startBeat + event.durationBeats <= loop.startBeat || event.startBeat >= loop.endBeat)
    : nextTarget.events;
  const updatedTarget = { ...nextTarget, events: [...replaceFiltered, ...sortedCopiedEvents].sort(byStartBeat) };
  const nextLayers = targetLayer
    ? project.layers.map((layer) => (layer.id === targetLayerId ? updatedTarget : layer))
    : [...project.layers, updatedTarget];
  return {
    project: { ...project, layers: nextLayers },
    take: {
      id: takeId,
      loopId: loop.id,
      targetLayerId,
      sourceLayerIds,
      eventIds: sortedCopiedEvents.map((event) => event.id),
      durationBeats: Number((loop.endBeat - loop.startBeat).toFixed(4)),
      overdubMode
    },
    selections
  };
}

export function findNote(project: ScoreProject, selection: NoteSelection | undefined) {
  if (!selection) return undefined;
  const layer = project.layers.find((candidate) => candidate.id === selection.layerId);
  const event = layer?.events.find((candidate): candidate is NoteEvent => {
    return candidate.kind === "note" && candidate.id === selection.eventId;
  });
  return layer && event ? { layer, event } : undefined;
}

export function normalizeSelections(project: ScoreProject, selections: NoteSelection[]): NoteSelection[] {
  return selections.filter((selection) => Boolean(findNote(project, selection)));
}

export function quantize(value: number, resolution: SnapResolution): number {
  return Number((Math.round(value / resolution) * resolution).toFixed(4));
}

function selectionKeySet(selections: NoteSelection[]) {
  return new Set(selections.map((selection) => selectionKey(selection.layerId, selection.eventId)));
}

function selectionKey(layerId: string, eventId: string) {
  return `${layerId}:${eventId}`;
}

function uniqueCopyId(existing: Set<string>, sourceId: string, suffix: string, index: number) {
  let candidate = `${sourceId}-${suffix}`;
  let counter = index + 1;
  while (existing.has(candidate)) {
    counter += 1;
    candidate = `${sourceId}-${suffix}-${counter}`;
  }
  existing.add(candidate);
  return candidate;
}

function byStartBeat(a: { startBeat: number }, b: { startBeat: number }) {
  return a.startBeat - b.startBeat;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function pitchToMidi(pitch: string): number {
  const match = pitch.match(/^([A-G])(#|b)?(-?\d+)$/);
  if (!match) return 60;
  const semitone: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (Number(match[3]) + 1) * 12 + semitone[match[1]] + accidental;
}

function clipNoteToLoop(event: NoteEvent, loop: LoopRegion): NoteEvent | undefined {
  const start = Math.max(event.startBeat, loop.startBeat);
  const end = Math.min(event.startBeat + event.durationBeats, loop.endBeat);
  if (end <= start) return undefined;
  return {
    ...event,
    startBeat: Number(start.toFixed(4)),
    durationBeats: Number((end - start).toFixed(4))
  };
}
