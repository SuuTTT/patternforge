import type { NoteEvent, Provenance, ScoreEvent, ScoreLayer, ScoreProject } from "./index";

export type GenerationBrief = {
  id: string;
  targetLayerId: string;
  instruction: string;
  key?: string;
  instrument?: "piano" | "trumpet-bb" | "flute" | "bass" | "drums";
  constraints: {
    keepMelodyFixed: boolean;
    maxChordExtension: "7th" | "9th" | "11th" | "free";
    bars: [number, number];
  };
};

export type ReviewItem = {
  eventId: string;
  layerId: string;
  provenance: Provenance;
  label: string;
};

export type RefinementOperator = "transpose_up" | "transpose_down" | "halve_velocity" | "mark_edited";

export type ParameterTransform =
  | { kind: "swing"; amountPct: number }
  | { kind: "humanize"; timingBeats: number; velocityPct: number; seed: number }
  | { kind: "quantize"; gridBeats: number; strengthPct: number }
  | { kind: "octave"; shift: number }
  | { kind: "density"; keepEvery: number };

export type GeneratorPath = "llm-pattern" | "symbolic-model";

export type GeneratedVariant = {
  id: string;
  path: GeneratorPath;
  targetLayerId: string;
  label: string;
  events: ScoreEvent[];
  constraintsSatisfied: boolean;
  validation: GenerationValidationReport;
};

export type GenerationValidationReport = {
  ok: boolean;
  violations: GenerationViolation[];
};

export type GenerationViolation = {
  eventId: string;
  code: "outside-scope" | "outside-range" | "unsupported-chord-extension";
  message: string;
};

export type RepairedVariant = {
  variant: GeneratedVariant;
  repaired: boolean;
  repairLog: string[];
};

export type VariantRating = {
  variantId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  acceptedEventCount: number;
  editDistanceToAccepted: number;
};

export function createGenerationBrief(
  targetLayerId: string,
  instruction: string,
  bars: [number, number]
): GenerationBrief {
  return {
    id: `brief-${targetLayerId}-${bars[0]}-${bars[1]}`,
    targetLayerId,
    instruction,
    instrument: targetLayerId === "bass" ? "bass" : targetLayerId === "drums" ? "drums" : "piano",
    constraints: {
      keepMelodyFixed: true,
      maxChordExtension: "9th",
      bars
    }
  };
}

export function proposedEventsFromBrief(brief: GenerationBrief): ScoreEvent[] {
  const [start] = brief.constraints.bars;
  const bright = brief.instruction.toLowerCase().includes("bright");
  const firstPitch = brief.instrument === "bass" ? (bright ? "C3" : "A2") : bright ? "C5" : "A3";
  const secondPitch = brief.instrument === "bass" ? (bright ? "E3" : "E2") : bright ? "E5" : "E3";
  return [
    {
      kind: "note",
      id: `${brief.id}-answer-1`,
      pitch: firstPitch,
      startBeat: start * 4,
      durationBeats: 1,
      velocity: 0.68,
      provenance: "ai-unreviewed"
    },
    {
      kind: "note",
      id: `${brief.id}-answer-2`,
      pitch: secondPitch,
      startBeat: start * 4 + 2,
      durationBeats: 1,
      velocity: 0.62,
      provenance: "ai-unreviewed"
    }
  ];
}

export function addGeneratedEvents(project: ScoreProject, brief: GenerationBrief): ScoreProject {
  const generated = proposedEventsFromBrief(brief);
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === brief.targetLayerId ? { ...layer, events: [...layer.events, ...generated] } : layer
    )
  };
}

export function generateVariants(brief: GenerationBrief, count = 3): GeneratedVariant[] {
  const variants: GeneratedVariant[] = [];
  for (let index = 0; index < count; index += 1) {
    const path: GeneratorPath = index % 2 === 0 ? "llm-pattern" : "symbolic-model";
    const sourceEvents = proposedEventsFromBrief({
      ...brief,
      instruction: `${brief.instruction} ${path} ${index}`
    });
    const events = sourceEvents.map((event, eventIndex) => ({
      ...event,
      id: `${brief.id}-${path}-${index + 1}-${eventIndex + 1}`,
      provenance: "ai-unreviewed" as const
    }));
    const validation = validateGeneratedEvents(events, brief);
    variants.push({
      id: `${brief.id}-${path}-${index + 1}`,
      path,
      targetLayerId: brief.targetLayerId,
      label: `${path} variant ${index + 1}`,
      events,
      constraintsSatisfied: validation.ok,
      validation
    });
  }
  return variants;
}

export function applyVariant(project: ScoreProject, variant: GeneratedVariant): ScoreProject {
  if (!variant.validation.ok) {
    throw new Error(`Cannot apply invalid variant ${variant.id}: ${variant.validation.violations.map((item) => item.code).join(", ")}`);
  }
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === variant.targetLayerId ? { ...layer, events: [...layer.events, ...variant.events] } : layer
    )
  };
}

export function validateGeneratedEvents(events: ScoreEvent[], brief: GenerationBrief): GenerationValidationReport {
  const violations = events.flatMap((event) => validateGeneratedEvent(event, brief));
  return { ok: violations.length === 0, violations };
}

export function repairGeneratedVariant(variant: GeneratedVariant, brief: GenerationBrief): RepairedVariant {
  const validation = validateGeneratedEvents(variant.events, brief);
  if (validation.ok) {
    return { variant: { ...variant, validation, constraintsSatisfied: true }, repaired: false, repairLog: [] };
  }
  const [startBar, endBar] = brief.constraints.bars;
  const startBeat = startBar * 4;
  const endBeat = endBar * 4;
  const repairedEvents = variant.events.map((event) => {
    if (event.kind === "chord") {
      return {
        ...event,
        symbol: clampChordExtension(event.symbol, brief.constraints.maxChordExtension),
        startBeat: clamp(event.startBeat, startBeat, Math.max(startBeat, endBeat - event.durationBeats)),
        durationBeats: Math.min(event.durationBeats, Math.max(0.125, endBeat - startBeat))
      } satisfies ScoreEvent;
    }
    const range = instrumentRange(brief.instrument ?? "piano");
    const midi = pitchToMidi(event.pitch);
    return {
      ...event,
      pitch: midiToPitch(clamp(midi, range.low, range.high)),
      startBeat: clamp(event.startBeat, startBeat, Math.max(startBeat, endBeat - event.durationBeats)),
      durationBeats: Math.min(event.durationBeats, Math.max(0.125, endBeat - startBeat))
    } satisfies ScoreEvent;
  });
  const repairedValidation = validateGeneratedEvents(repairedEvents, brief);
  return {
    variant: {
      ...variant,
      events: repairedEvents,
      validation: repairedValidation,
      constraintsSatisfied: repairedValidation.ok
    },
    repaired: true,
    repairLog: [...new Set(validation.violations.map((item) => item.code))]
  };
}

export function rateVariant(
  variant: GeneratedVariant,
  rating: VariantRating["rating"],
  comment: string,
  acceptedEvents: ScoreEvent[] = variant.events
): VariantRating {
  return {
    variantId: variant.id,
    rating,
    comment,
    acceptedEventCount: acceptedEvents.length,
    editDistanceToAccepted: Math.abs(variant.events.length - acceptedEvents.length)
  };
}

export function variantExperimentReport(ratings: VariantRating[]) {
  const averageRating =
    ratings.length === 0 ? 0 : ratings.reduce((sum, item) => sum + item.rating, 0) / ratings.length;
  return {
    ratingCount: ratings.length,
    averageRating: Number(averageRating.toFixed(2)),
    bestVariantId: [...ratings].sort((a, b) => b.rating - a.rating)[0]?.variantId ?? null,
    loggedForResearch: true
  };
}

export function reviewQueue(project: ScoreProject): ReviewItem[] {
  return project.layers.flatMap((layer) =>
    layer.events
      .filter((event) => event.provenance === "ai-unreviewed")
      .map((event) => ({
        eventId: event.id,
        layerId: layer.id,
        provenance: event.provenance,
        label: event.kind === "note" ? event.pitch : event.symbol
      }))
  );
}

export function applyRefinement(
  project: ScoreProject,
  layerId: string,
  operator: RefinementOperator
): ScoreProject {
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === layerId ? { ...layer, events: layer.events.map((event) => refineEvent(event, operator)) } : layer
    )
  };
}

export function applyParameterTransform(
  project: ScoreProject,
  layerId: string,
  transform: ParameterTransform
): ScoreProject {
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === layerId ? { ...layer, events: transformEvents(layer.events, transform) } : layer
    )
  };
}

export function transformLabel(transform: ParameterTransform): string {
  if (transform.kind === "swing") return `swing ${transform.amountPct}%`;
  if (transform.kind === "humanize") return `humanize ${transform.timingBeats} beats seed ${transform.seed}`;
  if (transform.kind === "quantize") return `quantize ${transform.gridBeats} @ ${transform.strengthPct}%`;
  if (transform.kind === "octave") return `octave ${transform.shift > 0 ? "+" : ""}${transform.shift}`;
  return `density keep every ${transform.keepEvery}`;
}

function refineEvent(event: ScoreEvent, operator: RefinementOperator): ScoreEvent {
  if (operator === "mark_edited") {
    return { ...event, provenance: "ai-edited" };
  }
  if (event.kind !== "note") {
    return event;
  }
  if (operator === "halve_velocity") {
    return { ...event, velocity: Number((event.velocity * 0.5).toFixed(2)), provenance: "ai-edited" };
  }
  return { ...event, pitch: transposePitch(event, operator), provenance: "ai-edited" };
}

function transformEvents(events: ScoreEvent[], transform: ParameterTransform): ScoreEvent[] {
  const filtered =
    transform.kind === "density"
      ? events.filter((event, index) => event.kind !== "note" || index % Math.max(1, transform.keepEvery) === 0)
      : events;
  return filtered.map((event, index) => transformEvent(event, transform, index));
}

function transformEvent(event: ScoreEvent, transform: ParameterTransform, index: number): ScoreEvent {
  if (event.kind !== "note") {
    return event;
  }
  if (transform.kind === "swing") {
    const offbeat = Math.round(event.startBeat * 2) % 2 === 1;
    return {
      ...event,
      startBeat: Number((event.startBeat + (offbeat ? transform.amountPct / 100 / 3 : 0)).toFixed(4)),
      provenance: "ai-edited"
    };
  }
  if (transform.kind === "humanize") {
    const jitter = seededNoise(transform.seed + index) * transform.timingBeats;
    const velocityJitter = seededNoise(transform.seed + index + 100) * (transform.velocityPct / 100);
    return {
      ...event,
      startBeat: Number(Math.max(0, event.startBeat + jitter).toFixed(4)),
      velocity: Number(Math.max(0, Math.min(1, event.velocity + velocityJitter)).toFixed(3)),
      provenance: "ai-edited"
    };
  }
  if (transform.kind === "quantize") {
    const target = Math.round(event.startBeat / transform.gridBeats) * transform.gridBeats;
    const strength = Math.max(0, Math.min(1, transform.strengthPct / 100));
    return {
      ...event,
      startBeat: Number((event.startBeat + (target - event.startBeat) * strength).toFixed(4)),
      provenance: "ai-edited"
    };
  }
  if (transform.kind === "octave") {
    return { ...event, pitch: shiftOctave(event.pitch, transform.shift), provenance: "ai-edited" };
  }
  return { ...event, provenance: "ai-edited" };
}

function isWithinBrief(event: ScoreEvent, brief: GenerationBrief) {
  const [startBar, endBar] = brief.constraints.bars;
  const startBeat = startBar * 4;
  const endBeat = endBar * 4;
  return event.startBeat >= startBeat && event.startBeat + event.durationBeats <= endBeat;
}

function validateGeneratedEvent(event: ScoreEvent, brief: GenerationBrief): GenerationViolation[] {
  const violations: GenerationViolation[] = [];
  if (!isWithinBrief(event, brief)) {
    violations.push({
      eventId: event.id,
      code: "outside-scope",
      message: `${event.id} is outside bars ${brief.constraints.bars[0]}-${brief.constraints.bars[1]}`
    });
  }
  if (event.kind === "note") {
    const range = instrumentRange(brief.instrument ?? "piano");
    const midi = pitchToMidi(event.pitch);
    if (midi < range.low || midi > range.high) {
      violations.push({
        eventId: event.id,
        code: "outside-range",
        message: `${event.pitch} is outside ${brief.instrument ?? "piano"} range`
      });
    }
  }
  if (event.kind === "chord" && !chordExtensionAllowed(event.symbol, brief.constraints.maxChordExtension)) {
    violations.push({
      eventId: event.id,
      code: "unsupported-chord-extension",
      message: `${event.symbol} exceeds ${brief.constraints.maxChordExtension}`
    });
  }
  return violations;
}

function transposePitch(event: NoteEvent, operator: "transpose_up" | "transpose_down") {
  const match = event.pitch.match(/^([A-G])(#?)(\d)$/);
  if (!match) return event.pitch;
  const [, letter, accidental, octaveText] = match;
  const octave = Number(octaveText) + (operator === "transpose_up" ? 1 : -1);
  return `${letter}${accidental}${Math.max(0, octave)}`;
}

function shiftOctave(pitch: string, shift: number) {
  const match = pitch.match(/^([A-G])(#?)(\d)$/);
  if (!match) return pitch;
  return `${match[1]}${match[2]}${Math.max(0, Number(match[3]) + shift)}`;
}

function pitchToMidi(pitch: string): number {
  const match = pitch.match(/^([A-G])([#b]?)(-?\d+)$/);
  if (!match) return 60;
  const semitone: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (Number(match[3]) + 1) * 12 + semitone[match[1]] + accidental;
}

function midiToPitch(midi: number): string {
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function instrumentRange(instrument: NonNullable<GenerationBrief["instrument"]>) {
  const ranges: Record<NonNullable<GenerationBrief["instrument"]>, { low: number; high: number }> = {
    piano: { low: pitchToMidi("A0"), high: pitchToMidi("C8") },
    "trumpet-bb": { low: pitchToMidi("F#3"), high: pitchToMidi("C6") },
    flute: { low: pitchToMidi("C4"), high: pitchToMidi("D7") },
    bass: { low: pitchToMidi("E1"), high: pitchToMidi("G4") },
    drums: { low: pitchToMidi("C2"), high: pitchToMidi("B2") }
  };
  return ranges[instrument];
}

function chordExtensionAllowed(symbol: string, max: GenerationBrief["constraints"]["maxChordExtension"]): boolean {
  if (max === "free") return true;
  const rank = chordRank(symbol);
  const maxRank = max === "7th" ? 7 : max === "9th" ? 9 : 11;
  return rank <= maxRank;
}

function chordRank(symbol: string): number {
  if (/13/.test(symbol)) return 13;
  if (/11/.test(symbol)) return 11;
  if (/9/.test(symbol)) return 9;
  if (/7/.test(symbol)) return 7;
  return 5;
}

function clampChordExtension(symbol: string, max: GenerationBrief["constraints"]["maxChordExtension"]): string {
  if (chordExtensionAllowed(symbol, max)) return symbol;
  return symbol.replace(/13|11|9/g, max === "7th" ? "7" : max === "9th" ? "9" : "11");
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function seededNoise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2;
}

export function undoNode(project: ScoreProject, label: string) {
  return {
    id: `undo-${project.id}-${Date.now()}`,
    projectId: project.id,
    label,
    layerCount: project.layers.length,
    eventCount: project.layers.reduce((sum, layer) => sum + layer.events.length, 0)
  };
}

export function layerEventCount(layer: ScoreLayer) {
  return layer.events.length;
}
