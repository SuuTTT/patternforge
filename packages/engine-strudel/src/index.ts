import type {
  ChordEvent,
  EngineAdapter,
  EngineCapabilities,
  EngineEvaluation,
  EngineParseResult,
  NoteEvent,
  ScoreEvent,
  ScoreLayer,
  ScoreProject
} from "@patternforge/score-model";

export type EngineCompileResult = {
  engine: "strudel";
  code: string;
  warnings: string[];
};

export const strudelCapabilities: EngineCapabilities = {
  engine: "strudel",
  canCompile: true,
  canParse: true,
  canEvaluate: true,
  supportsVelocity: true,
  supportsGain: true
};

let runtimeState: EngineEvaluation = {
  status: "stopped",
  engine: "strudel",
  codeHash: "00000000",
  evaluatedAt: new Date(0).toISOString(),
  warnings: []
};

export function compileProjectToStrudel(project: ScoreProject, layerIds?: string[]): EngineCompileResult {
  const selectedLayerIds = new Set(layerIds ?? project.layers.map((layer) => layer.id));
  const lines = [
    `// ${project.title} · ${project.bpm} bpm · ${project.key}`,
    `setcps(${(project.bpm / 60 / 4).toFixed(3)})`,
    ...project.layers
      .filter((layer) => !layer.muted && selectedLayerIds.has(layer.id))
      .map((layer) => compileLayer(layer))
  ];
  return {
    engine: "strudel",
    code: lines.join("\n"),
    warnings: project.layers.filter((layer) => layer.locked).map((layer) => `${layer.name} is locked`)
};
}

export function compileLayer(layer: ScoreLayer): string {
  const pattern = layer.events.map(eventToPatternToken).join(" ");
  const velocities = layer.events.map(eventToVelocityToken).join(" ");
  const gain = layer.solo ? ".gain(1.1)" : ".gain(0.85)";
  return `stack(\"${layer.id}:${escapeLayerName(layer.name)}\", note(\"${pattern}\").velocity(\"${velocities}\")${gain})`;
}

export function parseStrudelMiniNotation(code: string): EngineParseResult {
  const layers: ScoreLayer[] = [];
  const warnings: string[] = [];
  const linePattern = /stack\("([^"]+)",\s*note\("([^"]*)"\)\.velocity\("([^"]*)"\)\.gain\(([^)]+)\)\)/g;
  let match: RegExpExecArray | null;
  while ((match = linePattern.exec(code))) {
    const [id, name] = parseLayerLabel(match[1]);
    const eventTokens = match[2].trim().split(/\s+/).filter(Boolean);
    const velocityTokens = match[3].trim().split(/\s+/).filter(Boolean);
    const events = eventTokens.map((token, index) => tokenToEvent(token, velocityTokens[index], `${id}-${index}`));
    if (events.some((event) => !event)) {
      warnings.push(`Layer ${id} contained unsupported tokens.`);
    }
    layers.push({
      id,
      name,
      engine: "strudel",
      muted: false,
      solo: Number(match[4]) > 1,
      locked: false,
      events: events.filter((event): event is ScoreEvent => Boolean(event))
    });
  }
  if (layers.length === 0) {
    return { ok: false, message: "No parseable Strudel stack(note(...).velocity(...).gain(...)) layers found." };
  }
  return { ok: true, score: { layers, warnings } };
}

export function evaluateStrudel(code: string): EngineEvaluation {
  runtimeState = {
    status: "running",
    engine: "strudel",
    codeHash: stableHash(code),
    evaluatedAt: new Date().toISOString(),
    warnings: parseStrudelMiniNotation(code).ok ? [] : ["Code is running as code-authoritative; parse-back failed."]
  };
  return runtimeState;
}

export function stopStrudel(): EngineEvaluation {
  runtimeState = {
    ...runtimeState,
    status: "stopped",
    evaluatedAt: new Date().toISOString()
  };
  return runtimeState;
}

export function createStrudelAdapter(): EngineAdapter {
  return {
    id: "strudel",
    capabilities: strudelCapabilities,
    compile: compileProjectToStrudel,
    parse: parseStrudelMiniNotation,
    evaluate: evaluateStrudel,
    stop: stopStrudel
  };
}

function eventToPatternToken(event: ScoreEvent): string {
  if (event.kind === "note") {
    return `${event.pitch}@${formatBeat(event.startBeat)}+${formatBeat(event.durationBeats)}`;
  }
  return `[${event.symbol}]@${formatBeat(event.startBeat)}+${formatBeat(event.durationBeats)}`;
}

function eventToVelocityToken(event: ScoreEvent): string {
  return event.kind === "note" ? formatVelocity(event.velocity) : "0.65";
}

function tokenToEvent(token: string, velocityToken: string | undefined, fallbackId: string): ScoreEvent | undefined {
  const match = token.match(/^(\[[^\]]+\]|[A-G](?:#|b)?-?\d+)@([0-9.]+)\+([0-9.]+)$/);
  if (!match) return undefined;
  const rawPitchOrChord = match[1];
  const startBeat = Number(match[2]);
  const durationBeats = Number(match[3]);
  if (rawPitchOrChord.startsWith("[")) {
    return {
      kind: "chord",
      id: fallbackId,
      symbol: rawPitchOrChord.slice(1, -1),
      startBeat,
      durationBeats,
      provenance: "human"
    } satisfies ChordEvent;
  }
  return {
    kind: "note",
    id: fallbackId,
    pitch: rawPitchOrChord,
    startBeat,
    durationBeats,
    velocity: Number(velocityToken ?? "0.72"),
    provenance: "human"
  } satisfies NoteEvent;
}

function parseLayerLabel(label: string): [string, string] {
  const [id, ...rest] = label.split(":");
  return [id || "layer", rest.join(":") || id || "Layer"];
}

function escapeLayerName(value: string): string {
  return value.replace(/"/g, "'");
}

function formatBeat(value: number): string {
  return Number(value.toFixed(4)).toString();
}

function formatVelocity(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function stableHash(code: string): string {
  let hash = 0;
  for (const char of code) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
