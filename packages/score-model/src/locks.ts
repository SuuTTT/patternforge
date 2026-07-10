import type { ScoreEvent, ScoreProject, Provenance } from "./index";

export type LockScope =
  | { kind: "note"; layerId: string; eventId: string }
  | { kind: "bar"; layerId: string; bar: number }
  | { kind: "layer"; layerId: string }
  | { kind: "section"; sectionId: string };

export type PartialAcceptRequest = {
  layerId: string;
  proposedEvents: ScoreEvent[];
  eventIds?: string[];
  barRange?: [number, number];
  locks?: LockScope[];
};

export type PartialAcceptResult = {
  project: ScoreProject;
  acceptedEventIds: string[];
  rejectedEventIds: string[];
  lockedEventIds: string[];
};

export function isEventLocked(
  project: ScoreProject,
  layerId: string,
  event: Pick<ScoreEvent, "id" | "startBeat" | "durationBeats">,
  locks: LockScope[] = []
): boolean {
  const eventStartBar = beatToBar(event.startBeat);
  const eventEndBar = beatToBar(Math.max(event.startBeat, event.startBeat + event.durationBeats - 0.0001));
  return locks.some((lock) => {
    if (lock.kind === "note") {
      return lock.layerId === layerId && lock.eventId === event.id;
    }
    if (lock.kind === "bar") {
      return lock.layerId === layerId && eventStartBar <= lock.bar && eventEndBar >= lock.bar;
    }
    if (lock.kind === "layer") {
      return lock.layerId === layerId;
    }
    const section = project.sections.find((item) => item.id === lock.sectionId);
    if (!section) {
      return false;
    }
    return event.startBeat < section.endBeat && event.startBeat + event.durationBeats > section.startBeat;
  });
}

export function partialAccept(project: ScoreProject, request: PartialAcceptRequest): PartialAcceptResult {
  const requestedIds = new Set(request.eventIds);
  const acceptedEventIds: string[] = [];
  const rejectedEventIds: string[] = [];
  const lockedEventIds: string[] = [];
  const acceptedEvents: ScoreEvent[] = [];

  for (const event of request.proposedEvents) {
    const inRequestedSet = requestedIds.size === 0 || requestedIds.has(event.id);
    const inBars = request.barRange === undefined || eventOverlapsBars(event, request.barRange);
    if (!inRequestedSet || !inBars) {
      rejectedEventIds.push(event.id);
      continue;
    }
    if (isEventLocked(project, request.layerId, event, request.locks)) {
      lockedEventIds.push(event.id);
      continue;
    }
    acceptedEventIds.push(event.id);
    acceptedEvents.push(withProvenance(event, "ai-accepted"));
  }

  return {
    project: {
      ...project,
      layers: project.layers.map((layer) =>
        layer.id === request.layerId ? { ...layer, events: [...layer.events, ...acceptedEvents] } : layer
      )
    },
    acceptedEventIds,
    rejectedEventIds,
    lockedEventIds
  };
}

export function lockSummary(locks: LockScope[]) {
  return {
    total: locks.length,
    notes: locks.filter((lock) => lock.kind === "note").length,
    bars: locks.filter((lock) => lock.kind === "bar").length,
    layers: locks.filter((lock) => lock.kind === "layer").length,
    sections: locks.filter((lock) => lock.kind === "section").length
  };
}

function eventOverlapsBars(event: ScoreEvent, [startBar, endBar]: [number, number]): boolean {
  const startBeat = startBar * 4;
  const endBeat = endBar * 4;
  return event.startBeat < endBeat && event.startBeat + event.durationBeats > startBeat;
}

function beatToBar(beat: number) {
  return Math.floor(beat / 4);
}

function withProvenance(event: ScoreEvent, provenance: Provenance): ScoreEvent {
  return { ...event, provenance };
}
