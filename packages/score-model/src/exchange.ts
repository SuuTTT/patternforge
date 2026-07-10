import {
  chord,
  note,
  parseProject,
  serializeProject,
  type ChordEvent,
  type NoteEvent,
  type ScoreEvent,
  type ScoreLayer,
  type ScoreProject
} from "./index";

export type ExportBundle = {
  projectJson: string;
  midiLikeCsv: string;
  musicXmlSketch: string;
};

export function exportBundle(project: ScoreProject): ExportBundle {
  return {
    projectJson: serializeProject(project),
    midiLikeCsv: exportMidiLikeCsv(project),
    musicXmlSketch: exportMusicXmlSketch(project)
  };
}

export function importProjectJson(json: string): ScoreProject {
  return parseProject(json);
}

export function exportMidiLikeCsv(project: ScoreProject): string {
  const rows = ["layer,event_type,pitch_or_symbol,start,duration,velocity,provenance"];
  for (const layer of project.layers) {
    for (const event of layer.events) {
      rows.push([layer.id, event.kind, eventLabel(event), event.startBeat, event.durationBeats, eventVelocity(event), event.provenance].join(","));
    }
  }
  return rows.join("\n");
}

export function exportMusicXmlSketch(project: ScoreProject): string {
  const measures = project.layers
    .flatMap((layer) => layer.events.map((event) => `<note layer="${layer.id}" provenance="${event.provenance}">${eventLabel(event)}</note>`))
    .join("");
  return `<score-partwise title="${escapeXml(project.title)}" key="${escapeXml(project.key)}">${measures}</score-partwise>`;
}

export function importSimplePattern(layerId: string, code: string): ScoreLayer {
  const tokens = code
    .replace(/[^\w#/-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const events = tokens.map((token, index) =>
    token.includes("/") || /^[A-G][a-zA-Z0-9#]*$/.test(token)
      ? chord(`imported-chord-${index}`, token, index * 2, 2, "ai-unreviewed")
      : note(`imported-note-${index}`, token.toUpperCase(), index, 1, 0.7, "ai-unreviewed")
  );
  return {
    id: layerId,
    name: `Imported ${layerId}`,
    engine: "strudel",
    muted: false,
    solo: false,
    locked: false,
    events
  };
}

function eventLabel(event: ScoreEvent) {
  return event.kind === "note" ? event.pitch : event.symbol;
}

function eventVelocity(event: NoteEvent | ChordEvent) {
  return event.kind === "note" ? event.velocity : "";
}

function escapeXml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}
