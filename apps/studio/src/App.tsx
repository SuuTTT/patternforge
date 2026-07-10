import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowUp, BookOpen, Check, ChevronLeft, ChevronRight, Copy, FileAudio, GitBranch, Magnet, Minus, Music2, Pause, Play, Plus, Radio, Redo2, RotateCcw, Scan, SlidersHorizontal, Sparkles, Trash2, Undo2, Upload, X } from "lucide-react";
import {
  acceptProposal,
  createDemoProject,
  createProposal,
  rejectProposal,
  summarizeProvenance,
  analyzeHarmony,
  exportBundle,
  exportProjectArtifacts,
  applyNotationEdit,
  projectToMusicXml,
  projectToNotationSummary,
  partialAccept,
  lockSummary,
  addGeneratedEvents,
  applyParameterTransform,
  applyRefinement,
  createPracticeExercise,
  createGenerationBrief,
  createCorrectionSession,
  createNotationAnchors,
  branchHistoryFrom,
  createGitCommitPlan,
  createHistorySnapshot,
  extractProgressionAsSnippet,
  generateVariants,
  rateVariant,
  variantExperimentReport,
  applySnippet,
  createTheoryLesson,
  critiqueComposition,
  checkCurriculumExercise,
  listCurriculumLessons,
  attachAnalysis,
  quantizeTranscribedNotes,
  toggleCorrectionAudition,
  transcribedNotesToLayer,
  libraryIndex,
  searchSnippets,
  applyArrangementTrick,
  arrangementTrickLesson,
  listArrangementTricks,
  reviewQueue,
  undoNode,
  toPianoRoll,
  applyVelocityRamp,
  automationValueAt,
  createAutomationLane,
  deleteSelectedNotes,
  duplicateSelectedNotes,
  normalizeSelections,
  quantizeSelectedNotes,
  updateSelectedNote,
  createOutputRoutingPlan,
  recordMidiInputToLayer,
  createLoopRegion,
  cropProjectToLoop,
  recordAutomationGesture,
  recordLoopPlaybackTake,
  selectNotesInRange,
  velocityLaneForSelection,
  type LoopRegion,
  type NoteEvent,
  type Proposal,
  type ScoreProject,
  tutorialCompletionStorageKey,
  tutorialView,
  nextTutorialStep,
  previousTutorialStep,
  restartTutorial,
  searchWiki,
  clearWikiSearch,
  type SnapResolution,
  type TutorialState,
  type TutorialTarget,
  type WikiSearchState,
  createRollTimeline,
  rollNoteGeometry,
  clientXToBeat,
  deltaClientXToBeats,
  rulerBeats
} from "@patternforge/score-model";
import { compileProjectToStrudel } from "@patternforge/engine-strudel";
import { glicolCapabilities } from "@patternforge/engine-glicol";
import { DEFAULT_STARTUP_TRACK, resolveStartupTrack, uploadAudioFile, type UploadedArtifact } from "./uploadClient";

type PlaybackHandle = {
  stop: () => void;
};

type SelectedNote = {
  layerId: string;
  eventId: string;
};

type DragMode = "move" | "resize";
type RollMode = "draw" | "marquee" | "loop";

type MlJobView = {
  id: string;
  kind: "separation" | "transcription" | "analysis";
  adapter: string;
  status: "queued" | "running" | "completed" | "failed";
  input_path: string;
  progress_pct: number;
  privacy: string;
  outputs: Record<string, unknown>;
};

type DetailTab = "audio" | "notes" | "analysis" | "code" | "notation";
type HelpMode = "tutorial" | "wiki";
type TranscriptionProfile = "piano" | "solo" | "mixed";

const runtimeEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const ML_SIDECAR_URL = runtimeEnv.VITE_ML_SIDECAR_URL?.replace(/\/$/, "") || "/ml";
const BRIDGE_URL = runtimeEnv.VITE_BRIDGE_URL?.replace(/\/$/, "") || "";
type ProjectMutation = ScoreProject | ((current: ScoreProject) => ScoreProject);

async function responseError(response: Response): Promise<string> {
  try {
    const payload = await response.json() as { detail?: unknown };
    const detail = payload.detail;
    if (typeof detail === "string") return detail;
    if (detail && typeof detail === "object" && "error" in detail) return String((detail as { error: unknown }).error);
    return JSON.stringify(payload);
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

type DragState = {
  selection: SelectedNote;
  mode: DragMode;
  originClientX: number;
  originClientY: number;
  originStartBeat: number;
  originDurationBeats: number;
  originPitch: string;
};

type NotationAnchorView = ReturnType<typeof createNotationAnchors>[number];

const pitchOptions = [
  "C1",
  "C#1",
  "D1",
  "Eb1",
  "E1",
  "F1",
  "F#1",
  "G1",
  "Ab1",
  "A1",
  "Bb1",
  "B1",
  "C2",
  "C#2",
  "D2",
  "Eb2",
  "E2",
  "F2",
  "F#2",
  "G2",
  "Ab2",
  "A2",
  "Bb2",
  "B2",
  "C3",
  "C#3",
  "D3",
  "Eb3",
  "E3",
  "F3",
  "F#3",
  "G3",
  "Ab3",
  "A3",
  "Bb3",
  "B3",
  "C4",
  "C#4",
  "D4",
  "Eb4",
  "E4",
  "F4",
  "F#4",
  "G4",
  "Ab4",
  "A4",
  "Bb4",
  "B4",
  "C5",
  "C#5",
  "D5",
  "Eb5",
  "E5",
  "F5",
  "F#5",
  "G5",
  "Ab5",
  "A5",
  "Bb5",
  "B5",
  "C6",
  "C#6",
  "D6",
  "Eb6",
  "E6",
  "F6",
  "F#6",
  "G6",
  "Ab6",
  "A6",
  "Bb6",
  "B6",
  "C7",
  "C#7",
  "D7",
  "Eb7",
  "E7",
  "F7",
  "F#7",
  "G7",
  "Ab7",
  "A7",
  "Bb7",
  "B7"
];

const rollPitchLanes = [...pitchOptions].reverse();

const pitchClass: Record<string, number> = {
  C: 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  F: 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11
};

function pitchToFrequency(pitch: string): number {
  const match = /^([A-G](?:#|b)?)(-?\d)$/.exec(pitch);
  if (!match) return 220;
  const [, name, octaveText] = match;
  const midi = (Number(octaveText) + 1) * 12 + pitchClass[name];
  return 440 * 2 ** ((midi - 69) / 12);
}

function transposePitchLabel(pitch: string, semitones: number): string {
  const match = /^([A-G](?:#|b)?)(-?\d)$/.exec(pitch);
  if (!match) return pitch;
  const [, name, octaveText] = match;
  const midi = (Number(octaveText) + 1) * 12 + pitchClass[name] + semitones;
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function chordToPitches(symbol: string): string[] {
  const match = /^([A-G](?:#|b)?)(.*)$/.exec(symbol);
  if (!match) return ["A3", "C4", "E4"];
  const [, root, quality] = match;
  const rootMidi = 48 + pitchClass[root];
  const intervals = quality.includes("maj7")
    ? [0, 4, 7, 11]
    : quality.includes("m") && !quality.includes("maj")
      ? [0, 3, 7, 10]
      : quality.includes("9")
        ? [0, 4, 7, 10, 14]
        : [0, 4, 7];
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return intervals.map((interval) => {
    const midi = rootMidi + interval;
    const octave = Math.floor(midi / 12) - 1;
    return `${names[midi % 12]}${octave}`;
  });
}

function scheduleTone(
  context: AudioContext,
  output: AudioNode,
  frequency: number,
  startTime: number,
  durationSeconds: number,
  velocity: number,
  waveform: OscillatorType
) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  const safeDuration = Math.max(0.08, durationSeconds);
  osc.type = waveform;
  osc.frequency.setValueAtTime(frequency, startTime);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, velocity * 0.18), startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDuration);
  osc.connect(gain);
  gain.connect(output);
  osc.start(startTime);
  osc.stop(startTime + safeDuration + 0.04);
}

function scheduleDrum(context: AudioContext, output: AudioNode, event: NoteEvent, startTime: number) {
  const pitch = event.pitch;
  if (pitch === "C2") {
    scheduleTone(context, output, 64, startTime, 0.18, event.velocity, "sine");
    scheduleTone(context, output, 98, startTime + 0.01, 0.08, event.velocity * 0.65, "triangle");
    return;
  }
  if (pitch === "D2") {
    scheduleTone(context, output, 185, startTime, 0.16, event.velocity * 0.8, "square");
    scheduleTone(context, output, 330, startTime + 0.005, 0.08, event.velocity * 0.35, "sawtooth");
    return;
  }
  scheduleTone(context, output, 7200, startTime, 0.055, event.velocity * 0.35, "square");
}

function startProjectPreview(project: ScoreProject): PlaybackHandle {
  const AudioContextCtor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error("WebAudio is not available in this browser.");
  }
  const context = new AudioContextCtor();
  const master = context.createGain();
  master.gain.value = 0.72;
  master.connect(context.destination);
  const beatSeconds = 60 / project.bpm;
  const loopBeats = Math.max(...project.sections.map((section) => section.endBeat), 8);
  const loopSeconds = loopBeats * beatSeconds;
  const hasSolo = project.layers.some((layer) => layer.solo);
  const scheduleLoop = () => {
    const origin = context.currentTime + 0.05;
    for (const layer of project.layers) {
      if (layer.muted || (hasSolo && !layer.solo)) continue;
      for (const event of layer.events) {
        const start = origin + event.startBeat * beatSeconds;
        const duration = event.durationBeats * beatSeconds;
        if (event.kind === "note") {
          if (layer.id === "drums") {
            scheduleDrum(context, master, event, start);
          } else {
            scheduleTone(context, master, pitchToFrequency(event.pitch), start, duration, event.velocity, "triangle");
          }
        } else {
          for (const pitch of chordToPitches(event.symbol)) {
            scheduleTone(context, master, pitchToFrequency(pitch), start, duration * 0.92, 0.42, "sine");
          }
        }
      }
    }
  };
  scheduleLoop();
  const timer = window.setInterval(scheduleLoop, loopSeconds * 1000);
  return {
    stop: () => {
      window.clearInterval(timer);
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0.0001, context.currentTime, 0.025);
      window.setTimeout(() => void context.close(), 80);
    }
  };
}

function Transport({
  playing,
  audioStatus,
  onToggle
}: {
  playing: boolean;
  audioStatus: string;
  onToggle: () => void;
}) {
  return (
    <div className="transport">
      <button aria-label={playing ? "Stop" : "Play"} onClick={onToggle}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <span title={audioStatus}>{audioStatus}</span>
    </div>
  );
}

function NotationPanel({
  project,
  anchors,
  onSelect,
  onEdit
}: {
  project: ScoreProject;
  anchors: NotationAnchorView[];
  onSelect: (selection: SelectedNote) => void;
  onEdit: (anchor: NotationAnchorView, patch: Parameters<typeof applyNotationEdit>[2]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState("loading notation");
  const musicXml = useMemo(() => projectToMusicXml(project, "concert"), [project]);

  useEffect(() => {
    let cancelled = false;
    const target = containerRef.current;
    if (!target) return;
    target.replaceChildren();
    setStatus("loading OSMD");
    import("opensheetmusicdisplay")
      .then(({ OpenSheetMusicDisplay }) => {
        if (cancelled) return undefined;
        const osmd = new OpenSheetMusicDisplay(target, {
          autoResize: true,
          drawingParameters: "compacttight"
        });
        return osmd.load(musicXml).then(() => {
          if (cancelled) return;
          osmd.render();
          setStatus("OSMD rendered");
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        target.textContent = musicXml.slice(0, 220);
        setStatus(error instanceof Error ? `OSMD fallback: ${error.message}` : "OSMD fallback");
      });
    return () => {
      cancelled = true;
    };
  }, [musicXml]);

  return (
    <section className="panel notation">
      <h2><Music2 size={18} /> Notation</h2>
      <p className="loop-readout">{status} · concert pitch · {anchors.length} selectable anchor(s)</p>
      <div ref={containerRef} className="notation-canvas" />
      <div className="notation-anchors">
        {anchors.slice(0, 8).map((anchor) => (
          <div className="notation-anchor-row" key={anchor.id}>
            <button
              aria-label={`Select notation ${anchor.label}`}
              title={`${anchor.label} · measure ${anchor.measureNumber}`}
              onClick={() => onSelect({ layerId: anchor.layerId, eventId: anchor.eventId })}
            >
              {anchor.label}
            </button>
            {anchor.kind === "note" ? (
              <>
                <button
                  aria-label={`Raise notation ${anchor.label}`}
                  title="Raise notation pitch"
                  onClick={() => onEdit(anchor, { pitch: transposePitchLabel(anchor.label, 1) })}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  aria-label={`Shorten notation ${anchor.label}`}
                  title="Shorten notation duration"
                  onClick={() => onEdit(anchor, { durationBeats: 0.5 })}
                >
                  <Minus size={14} />
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function findSelectedNote(project: ScoreProject, selection: SelectedNote | undefined) {
  return normalizeSelections(project, selection ? [selection] : [])[0]
    ? project.layers.flatMap((layer) =>
        layer.events
          .filter((event): event is NoteEvent => event.kind === "note")
          .map((event) => ({ layer, event }))
      ).find((item) => item.layer.id === selection?.layerId && item.event.id === selection.eventId)
    : undefined;
}

function updateNoteEvent(
  project: ScoreProject,
  selection: SelectedNote,
  patch: Partial<Pick<NoteEvent, "pitch" | "startBeat" | "durationBeats" | "velocity">> & { layerId?: string }
): ScoreProject {
  return updateSelectedNote(project, selection, patch);
}

function deleteNoteEvent(project: ScoreProject, selection: SelectedNote): ScoreProject {
  return deleteSelectedNotes(project, [selection]);
}

function snapBeat(value: number, resolution: SnapResolution = 0.25, maxBeat = Number.POSITIVE_INFINITY): number {
  return Math.min(maxBeat, Math.max(0, Math.round(value / resolution) * resolution));
}

function snapDuration(value: number, resolution: SnapResolution = 0.25): number {
  return Math.min(8, Math.max(resolution, Math.round(value / resolution) * resolution));
}

function clampIndex(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

function addEditableNote(
  project: ScoreProject,
  layerId: string,
  startBeat?: number,
  pitch?: string
): { project: ScoreProject; selection: SelectedNote } {
  const layer = project.layers.find((candidate) => candidate.id === layerId) ?? project.layers[0];
  const notes = layer.events.filter((event): event is NoteEvent => event.kind === "note");
  const nextStartBeat = startBeat ?? (notes.length > 0 ? Math.min(15, Math.max(...notes.map((event) => event.startBeat)) + 1) : 0);
  const nextNote: NoteEvent = {
    kind: "note",
    id: `edit-${Date.now()}`,
    pitch: pitch ?? (layer.id === "drums" ? "F#2" : "A3"),
    startBeat: snapBeat(nextStartBeat),
    durationBeats: 1,
    velocity: 0.72,
    provenance: "human"
  };
  return {
    project: {
      ...project,
      layers: project.layers.map((candidate) => {
        if (candidate.id !== layer.id) return candidate;
        return { ...candidate, events: [...candidate.events, nextNote].sort((a, b) => a.startBeat - b.startBeat) };
      })
    },
    selection: { layerId: layer.id, eventId: nextNote.id }
  };
}

function sameSelection(a: SelectedNote, b: SelectedNote) {
  return a.layerId === b.layerId && a.eventId === b.eventId;
}

function toggleSelection(selections: SelectedNote[], selection: SelectedNote) {
  return selections.some((item) => sameSelection(item, selection))
    ? selections.filter((item) => !sameSelection(item, selection))
    : [...selections, selection];
}

function NoteEditor({
  project,
  selection,
  onSelect,
  onChangeProject,
  selectedCount,
  onDuplicate,
  onQuantize,
  snapResolution,
  onSnapResolutionChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo
}: {
  project: ScoreProject;
  selection: SelectedNote | undefined;
  onSelect: (selection: SelectedNote | undefined) => void;
  onChangeProject: (project: ScoreProject) => void;
  selectedCount: number;
  onDuplicate: () => void;
  onQuantize: () => void;
  snapResolution: SnapResolution;
  onSnapResolutionChange: (resolution: SnapResolution) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const editableLayers = project.layers.filter((layer) => !layer.locked);
  const selected = findSelectedNote(project, selection);
  const activeLayerId = selected?.layer.id ?? editableLayers.find((layer) => layer.id !== "chords")?.id ?? editableLayers[0]?.id;
  const addNote = () => {
    const result = addEditableNote(project, activeLayerId);
    onChangeProject(result.project);
    onSelect(result.selection);
  };
  const patchNote = (patch: Parameters<typeof updateNoteEvent>[2]) => {
    if (!selection) return;
    const nextProject = updateNoteEvent(project, selection, patch);
    onChangeProject(nextProject);
    if (patch.layerId) {
      onSelect({ layerId: patch.layerId, eventId: selection.eventId });
    }
  };
  const deleteNote = () => {
    if (!selection) return;
    onChangeProject(deleteNoteEvent(project, selection));
    onSelect(undefined);
  };
  return (
    <section className="panel editor">
      <h2><SlidersHorizontal size={18} /> Note Editor</h2>
      <div className="editor-actions">
        <button aria-label="Add note" onClick={addNote} title="Add note"><Plus size={16} /></button>
        <button aria-label="Delete selected note" disabled={!selected} onClick={deleteNote} title="Delete"><Trash2 size={16} /></button>
        <button aria-label="Duplicate selected notes" disabled={selectedCount === 0} onClick={onDuplicate} title="Duplicate"><Copy size={16} /></button>
        <button aria-label="Quantize selected notes" disabled={selectedCount === 0} onClick={onQuantize} title="Quantize"><Magnet size={16} /></button>
        <button aria-label="Undo edit" disabled={!canUndo} onClick={onUndo} title="Undo"><Undo2 size={16} /></button>
        <button aria-label="Redo edit" disabled={!canRedo} onClick={onRedo} title="Redo"><Redo2 size={16} /></button>
      </div>
      <label className="snap-control">
        <span>Snap</span>
        <select value={snapResolution} onChange={(event) => onSnapResolutionChange(Number(event.target.value) as SnapResolution)}>
          <option value={1}>1 beat</option>
          <option value={0.5}>1/2 beat</option>
          <option value={0.25}>1/4 beat</option>
          <option value={0.125}>1/8 beat</option>
        </select>
        <small>{selectedCount} selected</small>
      </label>
      {selected ? (
        <div className="editor-form">
          <label>
            <span>Layer</span>
            <select value={selected.layer.id} onChange={(event) => patchNote({ layerId: event.target.value })}>
              {editableLayers.map((layer) => (
                <option key={layer.id} value={layer.id}>{layer.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Pitch</span>
            <select value={selected.event.pitch} onChange={(event) => patchNote({ pitch: event.target.value })}>
              {pitchOptions.map((pitch) => (
                <option key={pitch} value={pitch}>{pitch}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Start</span>
            <input
              min="0"
              max="15.75"
              step="0.25"
              type="number"
              value={selected.event.startBeat}
              onChange={(event) => patchNote({ startBeat: Number(event.target.value) })}
            />
          </label>
          <label>
            <span>Length</span>
            <input
              min="0.25"
              max="8"
              step="0.25"
              type="number"
              value={selected.event.durationBeats}
              onChange={(event) => patchNote({ durationBeats: Number(event.target.value) })}
            />
          </label>
          <label>
            <span>Velocity</span>
            <input
              min="0.05"
              max="1"
              step="0.05"
              type="range"
              value={selected.event.velocity}
              onChange={(event) => patchNote({ velocity: Number(event.target.value) })}
            />
          </label>
          <small>{selected.event.pitch}@{selected.event.startBeat}+{selected.event.durationBeats}</small>
        </div>
      ) : (
        <div className="empty">Select or add a note</div>
      )}
    </section>
  );
}

function LayerList({ project }: { project: ScoreProject }) {
  return (
    <section className="panel layers">
      <h2><SlidersHorizontal size={18} /> Layers</h2>
      {project.layers.map((layer) => (
        <article key={layer.id} className="layer-row">
          <b>{layer.name}</b>
          <span>{layer.engine} · {layer.events.length} events</span>
          <div className="toggles">
            <small>{layer.muted ? "muted" : "audible"}</small>
            <small>{layer.locked ? "locked" : "editable"}</small>
          </div>
        </article>
      ))}
    </section>
  );
}

function ProposalPanel({
  proposal,
  onAccept,
  onReject,
  helpActive
}: {
  proposal: Proposal | undefined;
  onAccept: () => void;
  onReject: () => void;
  helpActive?: boolean;
}) {
  return (
    <section className={`panel proposal ${helpActive ? "help-target-active" : ""}`} data-help-target="proposal-review">
      <h2><Sparkles size={18} /> AI Proposal Queue</h2>
      {proposal ? (
        <>
          <p>{proposal.rationale}</p>
          <div className="diff">
            <pre>{proposal.before}</pre>
            <pre>{proposal.after}</pre>
          </div>
          <div className="proposal-actions">
            <button aria-label="Accept proposal" onClick={onAccept}><Check size={16} /></button>
            <button aria-label="Reject proposal" onClick={onReject}><X size={16} /></button>
          </div>
        </>
      ) : (
        <div className="empty">No unreviewed AI proposals</div>
      )}
    </section>
  );
}

function HelpDrawer({
  open,
  mode,
  tutorialState,
  wikiState,
  onClose,
  onModeChange,
  onTutorialStateChange,
  onWikiStateChange
}: {
  open: boolean;
  mode: HelpMode;
  tutorialState: TutorialState;
  wikiState: WikiSearchState;
  onClose: () => void;
  onModeChange: (mode: HelpMode) => void;
  onTutorialStateChange: (state: TutorialState) => void;
  onWikiStateChange: (state: WikiSearchState) => void;
}) {
  if (!open) return null;
  const tutorial = tutorialView(tutorialState);
  const wiki = searchWiki(wikiState);
  const toggleCategory = (category: string) => {
    const categories = wikiState.categories.includes(category)
      ? wikiState.categories.filter((item) => item !== category)
      : [...wikiState.categories, category];
    onWikiStateChange({ ...wikiState, categories });
  };
  const openTutorialWiki = () => {
    onModeChange("wiki");
    onWikiStateChange({ query: "", categories: [], selectedSlug: tutorial.step.wikiSlug });
  };
  const next = () => onTutorialStateChange(nextTutorialStep(tutorialState));
  const previous = () => onTutorialStateChange(previousTutorialStep(tutorialState));
  const restart = () => onTutorialStateChange(restartTutorial());

  return (
    <div className="help-overlay" role="presentation">
      <aside className="help-drawer" role="dialog" aria-modal="true" aria-label="PatternForge help">
        <header className="help-header">
          <div>
            <h2><BookOpen size={17} /> Help</h2>
            <small>{tutorial.done ? "Tutorial completed" : "Interactive product help"}</small>
          </div>
          <button aria-label="Close help" title="Close" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="help-mode" role="tablist" aria-label="Help mode">
          <button role="tab" aria-selected={mode === "tutorial"} className={mode === "tutorial" ? "active" : ""} onClick={() => onModeChange("tutorial")}>Tutorial</button>
          <button role="tab" aria-selected={mode === "wiki"} className={mode === "wiki" ? "active" : ""} onClick={() => onModeChange("wiki")}>Wiki</button>
        </div>

        {mode === "tutorial" ? (
          <section className="help-panel tutorial-panel">
            <div className="tutorial-progress">
              <span>{tutorial.progressLabel}</span>
              <span>{tutorial.step.target.replace(/-/g, " ")}</span>
            </div>
            <h3>{tutorial.step.title}</h3>
            <p>{tutorial.step.instruction}</p>
            <button className="wiki-link" onClick={openTutorialWiki}>Open related wiki article</button>
            <div className="help-actions">
              <button aria-label="Previous tutorial step" title="Previous" disabled={!tutorial.canPrevious} onClick={previous}><ChevronLeft size={16} /></button>
              <button aria-label="Restart tutorial" title="Restart" onClick={restart}><RotateCcw size={16} /></button>
              <button aria-label={tutorial.canNext ? "Next tutorial step" : "Finish tutorial"} title={tutorial.canNext ? "Next" : "Finish"} onClick={next}>{tutorial.canNext ? <ChevronRight size={16} /> : <Check size={16} />}</button>
              <button aria-label="Close help" title="Close" onClick={onClose}><X size={16} /></button>
            </div>
          </section>
        ) : null}

        {mode === "wiki" ? (
          <section className="help-panel wiki-panel">
            <label className="wiki-search">
              <span>Search wiki</span>
              <input
                value={wikiState.query}
                onChange={(event) => onWikiStateChange({ ...wikiState, query: event.target.value })}
                placeholder="Search title, keyword, or text"
              />
            </label>
            <div className="wiki-filter" aria-label="Wiki categories">
              {wiki.categories.map((category) => (
                <button key={category} className={wikiState.categories.includes(category) ? "active" : ""} onClick={() => toggleCategory(category)}>{category}</button>
              ))}
            </div>
            <button className="wiki-clear" onClick={() => onWikiStateChange(clearWikiSearch(wikiState))}>Clear search</button>
            <div className="wiki-layout">
              <nav className="wiki-results" aria-label="Wiki results">
                {wiki.empty ? <div className="empty compact">No matching articles</div> : wiki.entries.map((entry) => (
                  <button
                    key={entry.slug}
                    className={wiki.selected?.slug === entry.slug ? "active" : ""}
                    onClick={() => onWikiStateChange({ ...wikiState, selectedSlug: entry.slug })}
                  >
                    <b>{entry.title}</b>
                    <span>{entry.category}</span>
                  </button>
                ))}
              </nav>
              <article className="wiki-article">
                {wiki.selected ? (
                  <>
                    <h3>{wiki.selected.title}</h3>
                    <p>{wiki.selected.summary}</p>
                    {wiki.selected.sections.map((section) => (
                      <section key={section.heading}>
                        <h4>{section.heading}</h4>
                        <p>{section.body}</p>
                      </section>
                    ))}
                  </>
                ) : <div className="empty compact">Select an article</div>}
              </article>
            </div>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

export default function App() {
  const initialProject = useMemo(() => createDemoProject(), []);
  const [project, setProject] = useState(initialProject);
  const [playing, setPlaying] = useState(false);
  const [audioStatus, setAudioStatus] = useState("ready");
  const playbackRef = useRef<PlaybackHandle | undefined>(undefined);
  const playbackProjectRef = useRef<ScoreProject | undefined>(undefined);
  const rollGridRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | undefined>(undefined);
  const [selectedNote, setSelectedNote] = useState<SelectedNote | undefined>();
  const [selectedNotes, setSelectedNotes] = useState<SelectedNote[]>([]);
  const [snapResolution, setSnapResolution] = useState<SnapResolution>(0.25);
  const [undoStack, setUndoStack] = useState<ScoreProject[]>([]);
  const [redoStack, setRedoStack] = useState<ScoreProject[]>([]);
  const [rollMode, setRollMode] = useState<RollMode>("draw");
  const [rollZoom, setRollZoom] = useState(32);
  const [transcriptionProfile, setTranscriptionProfile] = useState<TranscriptionProfile>("piano");
  const [detailTab, setDetailTab] = useState<DetailTab>("notes");
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpMode, setHelpMode] = useState<HelpMode>("tutorial");
  const [tutorialState, setTutorialState] = useState<TutorialState>(() => ({
    index: 0,
    completed: typeof window !== "undefined" && window.localStorage.getItem(tutorialCompletionStorageKey) === "true"
  }));
  const [wikiState, setWikiState] = useState<WikiSearchState>({ query: "", categories: [], selectedSlug: "quick-start" });
  const [uploadedArtifacts, setUploadedArtifacts] = useState<UploadedArtifact[]>([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | undefined>();
  const uploadAbortRef = useRef<AbortController | undefined>(undefined);
  const [mlJobs, setMlJobs] = useState<MlJobView[]>([]);
  const [mlStatus, setMlStatus] = useState(`sidecar ${ML_SIDECAR_URL}`);
  const [analysisResult, setAnalysisResult] = useState<Record<string, unknown> | undefined>();
  const [marqueeStart, setMarqueeStart] = useState<{ beat: number; pitch: string } | undefined>();
  const [loopRegion, setLoopRegion] = useState<LoopRegion>(() => createLoopRegion(0, 4));
  const [proposal, setProposal] = useState<Proposal | undefined>(() =>
    createProposal(
      initialProject,
      "Add a restrained syncopated bass answer in bars 3-4.",
      "bass",
      "n(0 0 7 5).s(\"sawtooth\").slow(2)"
    )
  );
  const compiled = compileProjectToStrudel(project);
  const provenance = summarizeProvenance(project);
  const pianoRoll = toPianoRoll(project);
  const rollTimeline = createRollTimeline(project, rollZoom);
  const rollRuler = rulerBeats(rollTimeline, 4);
  const harmony = analyzeHarmony(project);
  const bundle = exportBundle(project);
  const artifactExport = exportProjectArtifacts(project);
  const midiArtifacts = artifactExport.artifacts.filter((artifact) => artifact.kind === "midi");
  const wavArtifact = artifactExport.artifacts.find((artifact) => artifact.kind === "wav");
  const routingPlan = createOutputRoutingPlan(project);
  const notationSummary = projectToNotationSummary(project, "concert");
  const notationAnchors = createNotationAnchors(project, "concert");
  const notationSelectionPreview = notationAnchors.find((anchor) => anchor.layerId === "bass");
  const extractedProgression = extractProgressionAsSnippet(project, "current-progression", "Current progression", 0, 8);
  const queue = reviewQueue(project);
  const historyNode = undoNode(project, "current working score");
  const rootHistory = createHistorySnapshot(initialProject, "session start", {
    branch: "main",
    createdAt: "2026-07-08T00:00:00.000Z"
  });
  const branchHistory = branchHistoryFrom(rootHistory, project, "working-edit", "current working score", "2026-07-08T00:05:00.000Z");
  const gitCommitPlan = createGitCommitPlan(project, branchHistory);
  const lesson = createTheoryLesson(project, "intermediate", [0, 4]);
  const critique = critiqueComposition(project);
  const exercise = createPracticeExercise(project, "trumpet-bb", "bass");
  const curriculum = listCurriculumLessons();
  const curriculumCheck = checkCurriculumExercise(project, curriculum[0].id);
  const activeArtifact = uploadedArtifacts.find((artifact) => artifact.id === selectedArtifactId) ?? uploadedArtifacts.at(-1);
  const activeArtifactIsMlArtifact = Boolean(activeArtifact && !activeArtifact.source_url);
  const activeTutorial = tutorialView(tutorialState);
  const activeHelpTarget: TutorialTarget | undefined = helpOpen && helpMode === "tutorial" ? activeTutorial.step.target : undefined;
  const latestTranscriptionJob = [...mlJobs].reverse().find((job) => job.kind === "transcription");
  const latestAnalysisJob = [...mlJobs].reverse().find((job) => job.kind === "analysis");
  const tricks = listArrangementTricks();
  const trickLesson = arrangementTrickLesson(tricks[0].id);
  const variants = generateVariants(createGenerationBrief("bass", "bright answer", [2, 4]), 3);
  const variantReport = variantExperimentReport([
    rateVariant(variants[0], 4, "keeps the phrase editable")
  ]);
  const snippets = searchSnippets("jazz");
  const localLibrary = libraryIndex([project]);
  const lockStats = lockSummary([{ kind: "bar", layerId: "bass", bar: 2 }]);
  const selected = findSelectedNote(project, selectedNote);
  const activeSelections = selectedNotes.length > 0 ? normalizeSelections(project, selectedNotes) : selectedNote ? normalizeSelections(project, [selectedNote]) : [];
  const drawLayerId = selected?.layer.id ?? project.layers.find((layer) => layer.id === "bass")?.id ?? project.layers[0].id;
  const velocityLane = velocityLaneForSelection(project, activeSelections);
  const automationLane = createAutomationLane(drawLayerId, "velocity", [
    { beat: loopRegion.startBeat, value: velocityLane.at(0)?.velocity ?? 0.42 },
    { beat: (loopRegion.startBeat + loopRegion.endBeat) / 2, value: 0.78 },
    { beat: loopRegion.endBeat, value: velocityLane.at(-1)?.velocity ?? 0.58 }
  ], snapResolution);
  const automationProbe = automationValueAt(automationLane, 2);
  const recordedAutomationPreview = recordAutomationGesture(
    automationLane,
    [
      { beat: loopRegion.startBeat + snapResolution, value: 0.36 },
      { beat: Math.max(loopRegion.startBeat + snapResolution, loopRegion.endBeat - snapResolution), value: 0.88 }
    ],
    { resolution: snapResolution, replaceStartBeat: loopRegion.startBeat, replaceEndBeat: loopRegion.endBeat }
  );
  const loopTakePreview = recordLoopPlaybackTake(project, loopRegion, "loop-take", {
    takeId: "preview",
    sourceLayerIds: project.layers.filter((layer) => layer.id !== "loop-take" && layer.events.some((event) => event.kind === "note")).map((layer) => layer.id),
    overdubMode: "replace"
  });
  const midiCapturePreview = recordMidiInputToLayer(project, drawLayerId, [
    { midiNote: 69, startBeat: 8.33, durationBeats: 0.66, velocity: 0.71 }
  ], { quantizeBeats: snapResolution });


  const sidecarUrl = (path: string) => `${ML_SIDECAR_URL}${path}`;
  const artifactAudioSrc = (artifact: UploadedArtifact) => artifact.source_url ?? sidecarUrl(`/artifacts/${artifact.id}/content`);

  useEffect(() => {
    let cancelled = false;
    void resolveStartupTrack(ML_SIDECAR_URL)
      .then((result) => {
        if (cancelled) return;
        if (!result.artifact) {
          setMlStatus(`default track unavailable: ${DEFAULT_STARTUP_TRACK.url}`);
          return;
        }
        const artifact = result.artifact;
        setUploadedArtifacts((current) => current.some((item) => item.id === artifact.id) ? current : [artifact, ...current]);
        setSelectedArtifactId((current) => current ?? artifact.id);
        setDetailTab((current) => current === "notes" ? "audio" : current);
        setMlStatus(`loaded default ${artifact.title ?? artifact.filename} · ${artifact.profile ?? "piano"} · ${artifact.provenance ?? "project-authored"}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pollMlJob = async (jobId: string) => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const response = await fetch(sidecarUrl(`/jobs/${jobId}`));
      if (!response.ok) throw new Error(`job ${jobId}: ${await responseError(response)}`);
      const job = (await response.json()) as MlJobView;
      setMlJobs((current) => [job, ...current.filter((item) => item.id !== job.id)]);
      if (job.status === "completed" || job.status === "failed") return job;
      await new Promise((resolve) => window.setTimeout(resolve, 750));
    }
    throw new Error(`job ${jobId} did not finish`);
  };

  const uploadAudioFiles = async (files: FileList | File[]) => {
    const file = Array.from(files)[0];
    if (!file) return;
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setMlStatus(`uploading ${file.name} · 0%`);
    try {
      const artifact = await uploadAudioFile(file, {
        baseUrl: ML_SIDECAR_URL,
        signal: controller.signal,
        onProgress: (progress) => setMlStatus(`uploading ${file.name} · ${progress.pct}%`)
      });
      setUploadedArtifacts((current) => [...current.filter((item) => item.id !== artifact.id), artifact]);
      setSelectedArtifactId(artifact.id);
      setDetailTab("audio");
      setMlStatus(`uploaded ${artifact.filename}`);
    } catch (error) {
      setMlStatus(`upload failed: ${error instanceof Error ? error.message : "network error"}`);
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = undefined;
    }
  };

  const submitMlJob = async (kind: "analysis" | "transcription" | "separation") => {
    if (!activeArtifact) {
      setMlStatus("import audio first");
      return;
    }
    if (activeArtifact.source_url) {
      setMlStatus("upload the track before ML jobs");
      return;
    }
    if (kind === "transcription" && transcriptionProfile === "mixed") {
      setMlStatus("Mixed arrangement transcription requires stem separation plus a multitrack AMT model; v0.1.0 keeps playback and analysis available.");
      return;
    }
    const artifact = activeArtifact;
    const form = new FormData();
    form.append("artifact_id", artifact.id);
    if (kind === "transcription") form.append("instrument_hint", transcriptionProfile === "solo" ? "solo-instrument" : "piano");
    if (kind === "separation") form.append("stem_count", "4");
    setMlStatus(`${kind} queued for ${artifact.filename}`);
    const route = kind === "analysis" ? "/analyze" : kind === "transcription" ? "/transcribe" : "/separate";
    try {
      const response = await fetch(sidecarUrl(route), { method: "POST", body: form });
      if (!response.ok) {
        setMlStatus(`${kind} submit failed: ${await responseError(response)}`);
        return;
      }
      const submitted = (await response.json()) as MlJobView;
      setMlJobs((current) => [submitted, ...current.filter((item) => item.id !== submitted.id)]);
      const finished = await pollMlJob(submitted.id);
      if (finished.status === "failed") {
        setMlStatus(`${kind} failed: ${String(finished.outputs.error ?? "unknown error")}`);
        return;
      }
      setMlStatus(`${kind} ${finished.status}`);
      if (finished.status === "completed" && kind === "analysis") {
        setAnalysisResult(finished.outputs);
        const chords = Array.isArray(finished.outputs.chords) ? finished.outputs.chords as Array<{ beat: number; symbol: string; confidence: number }> : [];
        const sections = Array.isArray(finished.outputs.sections) ? finished.outputs.sections as ScoreProject["sections"] : [];
        commitProject((current) => attachAnalysis(current, {
          tempoBpm: Number(finished.outputs.tempo_bpm ?? current.bpm),
          key: String(finished.outputs.key ?? current.key),
          sections,
          chords
        }));
        setDetailTab("analysis");
      }
      if (finished.status === "completed" && kind === "transcription") {
        const notes = Array.isArray(finished.outputs.notes) ? finished.outputs.notes as Parameters<typeof transcribedNotesToLayer>[2] : [];
        if (notes.length > 0) {
          const profileLabel = transcriptionProfile === "solo" ? "Solo composite pitch transcription" : "Piano composite pitch transcription";
          const layer = transcribedNotesToLayer(`transcribed-${Date.now()}`, `${profileLabel}: ${artifact.filename}`, notes);
          commitProject((current) => ({ ...current, layers: [...current.layers, layer] }));
          setDetailTab("notes");
        }
      }
    } catch (error) {
      setMlStatus(`${kind} failed: ${error instanceof Error ? error.message : "network error"}`);
    }
  };

  const persistAcceptedHistory = (nextProject: ScoreProject, label = "accepted UI mutation") => {
    const node = createHistorySnapshot(nextProject, label, {
      parentId: branchHistory.id,
      branch: "working-edit",
      createdAt: new Date().toISOString()
    });
    if (!BRIDGE_URL) return;
    void fetch(`${BRIDGE_URL}/bridge/commit-history`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ project: nextProject, node })
    }).catch(() => {
      // Git persistence is best-effort when the local bridge is not running.
    });
  };

  const commitProject = (mutation: ProjectMutation) => {
    setProject((current) => {
      const nextProject = typeof mutation === "function" ? mutation(current) : mutation;
      setUndoStack((stack) => [...stack.slice(-19), current]);
      setRedoStack([]);
      persistAcceptedHistory(nextProject);
      return nextProject;
    });
  };

  const selectOnly = (selection: SelectedNote | undefined) => {
    setSelectedNote(selection);
    setSelectedNotes(selection ? [selection] : []);
  };

  const editFromNotation = (anchor: NotationAnchorView, patch: Parameters<typeof applyNotationEdit>[2]) => {
    const result = applyNotationEdit(project, anchor.id, patch, "concert");
    if (!result.changed) return;
    commitProject(result.project);
    selectOnly(result.selection);
  };

  const selectFromRoll = (selection: SelectedNote, additive: boolean) => {
    if (!additive) {
      selectOnly(selection);
      return;
    }
    const next = toggleSelection(selectedNotes.length > 0 ? selectedNotes : selectedNote ? [selectedNote] : [], selection);
    setSelectedNotes(next);
    setSelectedNote(next.at(-1));
  };

  const undoEdit = () => {
    const previous = undoStack.at(-1);
    if (!previous) return;
    setRedoStack((stack) => [...stack.slice(-19), project]);
    setUndoStack((stack) => stack.slice(0, -1));
    setProject(previous);
  };

  const redoEdit = () => {
    const next = redoStack.at(-1);
    if (!next) return;
    setUndoStack((stack) => [...stack.slice(-19), project]);
    setRedoStack((stack) => stack.slice(0, -1));
    setProject(next);
  };

  const duplicateSelection = () => {
    if (activeSelections.length === 0) return;
    const result = duplicateSelectedNotes(project, activeSelections, snapResolution, `copy-${Date.now()}`);
    commitProject(result.project);
    setSelectedNotes(result.selections);
    setSelectedNote(result.selections.at(-1));
  };

  const quantizeSelection = () => {
    if (activeSelections.length === 0) return;
    commitProject(quantizeSelectedNotes(project, activeSelections, snapResolution));
  };

  const applyVelocityShape = (startVelocity: number, endVelocity: number) => {
    if (activeSelections.length === 0) return;
    commitProject(applyVelocityRamp(project, activeSelections, startVelocity, endVelocity));
  };

  const beatFromClientX = (clientX: number) => {
    const rect = rollGridRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return clientXToBeat(clientX, rect.left, rollGridRef.current?.scrollLeft ?? 0, rollTimeline, snapResolution);
  };

  const pitchFromClientY = (clientY: number) => {
    const rect = rollGridRef.current?.getBoundingClientRect();
    if (!rect) return "A3";
    const lane = Math.min(
      rollPitchLanes.length - 1,
      Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * rollPitchLanes.length))
    );
    return rollPitchLanes[lane];
  };

  const drawNoteAtPointer = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const beat = beatFromClientX(event.clientX);
    const pitch = pitchFromClientY(event.clientY);
    if (rollMode === "marquee") {
      if (!marqueeStart) {
        setMarqueeStart({ beat, pitch });
        return;
      }
      const selections = selectNotesInRange(project, { startBeat: marqueeStart.beat, endBeat: beat, lowPitch: marqueeStart.pitch, highPitch: pitch });
      setSelectedNotes(selections);
      setSelectedNote(selections.at(-1));
      setMarqueeStart(undefined);
      return;
    }
    if (rollMode === "loop") {
      const nextLoop = createLoopRegion(loopRegion.startBeat, beat, snapResolution);
      setLoopRegion(nextLoop);
      return;
    }
    const result = addEditableNote(project, drawLayerId, beat, pitch);
    commitProject(result.project);
    selectOnly(result.selection);
  };

  const startLoopAtPointer = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || rollMode !== "loop") return;
    const beat = beatFromClientX(event.clientX);
    setLoopRegion(createLoopRegion(beat, beat + 4, snapResolution));
  };

  const cropToLoop = () => {
    commitProject(cropProjectToLoop(project, loopRegion));
  };

  const commitLoopTake = () => {
    const result = recordLoopPlaybackTake(project, loopRegion, "loop-take", {
      takeId: `take-${Date.now()}`,
      sourceLayerIds: project.layers.filter((layer) => layer.id !== "loop-take" && layer.events.some((event) => event.kind === "note")).map((layer) => layer.id),
      overdubMode: "replace"
    });
    commitProject(result.project);
    setSelectedNotes(result.selections);
    setSelectedNote(result.selections.at(-1));
  };

  const beginDragNote = (event: React.PointerEvent<HTMLButtonElement>, selection: SelectedNote) => {
    const target = findSelectedNote(project, selection);
    if (!target) return;
    const noteRect = event.currentTarget.getBoundingClientRect();
    const mode: DragMode = event.clientX >= noteRect.right - 12 ? "resize" : "move";
    event.currentTarget.setPointerCapture(event.pointerId);
    setUndoStack((stack) => [...stack.slice(-19), project]);
    setRedoStack([]);
    dragRef.current = {
      selection,
      mode,
      originClientX: event.clientX,
      originClientY: event.clientY,
      originStartBeat: target.event.startBeat,
      originDurationBeats: target.event.durationBeats,
      originPitch: target.event.pitch
    };
    selectOnly(selection);
  };

  const moveDraggedNote = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const rect = rollGridRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const deltaBeat = deltaClientXToBeats(event.clientX - drag.originClientX, rollTimeline);
    if (drag.mode === "resize") {
      setProject((current) =>
        updateNoteEvent(current, drag.selection, { durationBeats: snapDuration(drag.originDurationBeats + deltaBeat, snapResolution) })
      );
      return;
    }
    const originPitchIndex = Math.max(0, rollPitchLanes.indexOf(drag.originPitch));
    const deltaLane = Math.round(((event.clientY - drag.originClientY) / rect.height) * rollPitchLanes.length);
    const nextPitch = rollPitchLanes[clampIndex(originPitchIndex + deltaLane, rollPitchLanes.length - 1)];
    setProject((current) =>
      updateNoteEvent(current, drag.selection, {
        startBeat: snapBeat(drag.originStartBeat + deltaBeat, snapResolution, rollTimeline.endBeat - snapResolution),
        pitch: nextPitch
      })
    );
  };

  const endDragNote = () => {
    dragRef.current = undefined;
  };

  const stopPlayback = () => {
    playbackRef.current?.stop();
    playbackRef.current = undefined;
    playbackProjectRef.current = undefined;
    setPlaying(false);
    setAudioStatus("stopped");
  };

  const startPlayback = () => {
    try {
      playbackRef.current?.stop();
      playbackRef.current = startProjectPreview(project);
      playbackProjectRef.current = project;
      setPlaying(true);
      setAudioStatus(`playing ${project.bpm} bpm loop`);
    } catch (error) {
      setPlaying(false);
      setAudioStatus(error instanceof Error ? error.message : "audio unavailable");
    }
  };

  const togglePlayback = () => {
    if (playing) {
      stopPlayback();
    } else {
      startPlayback();
    }
  };

  useEffect(() => {
    return () => {
      playbackRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (playbackProjectRef.current === project) return;
    playbackRef.current?.stop();
    try {
      playbackRef.current = startProjectPreview(project);
      playbackProjectRef.current = project;
      setAudioStatus(`playing ${project.bpm} bpm loop`);
    } catch (error) {
      setPlaying(false);
      setAudioStatus(error instanceof Error ? error.message : "audio unavailable");
    }
  }, [project, playing]);

  useEffect(() => {
    const normalized = normalizeSelections(project, selectedNotes);
    if (normalized.length !== selectedNotes.length) {
      setSelectedNotes(normalized);
    }
    if (selectedNote && !findSelectedNote(project, selectedNote)) {
      setSelectedNote(normalized.at(-1));
    }
  }, [project, selectedNote, selectedNotes]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, select, textarea")) return;
      if (event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (event.key === "Escape" && helpOpen) {
        event.preventDefault();
        setHelpOpen(false);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undoEdit();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redoEdit();
        return;
      }
      if (!selectedNote) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelection();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        commitProject(deleteSelectedNotes(project, activeSelections));
        selectOnly(undefined);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedNote, activeSelections, project, undoStack, redoStack, helpOpen]);

  useEffect(() => {
    if (!helpOpen || helpMode !== "tutorial") return;
    if (activeTutorial.step.detailTab) setDetailTab(activeTutorial.step.detailTab);
  }, [helpOpen, helpMode, activeTutorial.step.detailTab]);

  useEffect(() => {
    window.localStorage.setItem(tutorialCompletionStorageKey, tutorialState.completed ? "true" : "false");
  }, [tutorialState.completed]);

  useEffect(() => {
    let cancelled = false;
    const pollBridge = async () => {
      try {
        if (!BRIDGE_URL) return;
        const response = await fetch(`${BRIDGE_URL}/bridge/events`);
        if (!response.ok) return;
        const payload = (await response.json()) as {
          events?: Array<
            | { kind: "proposal"; proposal: Proposal }
            | { kind: "transport"; action: "play" | "stop" }
          >;
        };
        if (cancelled) return;
        for (const event of payload.events ?? []) {
          if (event.kind === "proposal") {
            setProposal(event.proposal);
          }
          if (event.kind === "transport") {
            if (event.action === "play") {
              startPlayback();
            } else {
              stopPlayback();
            }
          }
        }
      } catch {
        // Bridge is optional during local UI-only audits.
      }
    };
    pollBridge();
    const interval = window.setInterval(pollBridge, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  const accept = () => {
    if (!proposal) return;
    commitProject((current) => acceptProposal(current, proposal));
    setProposal(undefined);
  };

  const reject = () => {
    if (!proposal) return;
    rejectProposal(proposal);
    setProposal(undefined);
  };

  return (
    <main className="studio live-shell">
      <header className="top-strip">
        <div className="brand-strip">
          <b>PatternForge</b>
          <span>{project.title}</span>
          <span>{project.bpm} bpm</span>
          <span>{project.key}</span>
        </div>
        <div className="top-controls">
          <button aria-label="Open help" title="Help" onClick={() => setHelpOpen(true)}><BookOpen size={16} /></button>
          <Transport playing={playing} audioStatus={`${audioStatus} · ${mlStatus}`} onToggle={togglePlayback} />
        </div>
      </header>

      <section className="ableton-shell">
        <aside className="browser-pane">
          <h2><FileAudio size={17} /> Browser</h2>
          <label
            className={`drop-zone ${activeHelpTarget === "browser-import" ? "help-target-active" : ""}`}
            data-help-target="browser-import"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void uploadAudioFiles(event.dataTransfer.files);
            }}
          >
            <Upload size={18} />
            <span>Import audio</span>
            <input type="file" accept=".wav,.mp3,.m4a,.flac,.ogg,audio/*" onChange={(event) => void uploadAudioFiles(event.currentTarget.files ?? [])} />
          </label>
          <div className={`browser-list ${activeHelpTarget === "clip-list" ? "help-target-active" : ""}`} data-help-target="clip-list">
            <b>Imports</b>
            {uploadedArtifacts.length === 0 ? <span>No imported clips</span> : uploadedArtifacts.map((artifact) => (
              <button
                key={artifact.id}
                className={artifact.id === activeArtifact?.id ? "browser-item active" : "browser-item"}
                onClick={() => {
                  setSelectedArtifactId(artifact.id);
                  setDetailTab("audio");
                }}
              >
                <FileAudio size={14} />
                <span>{artifact.filename}</span>
              </button>
            ))}
          </div>
          <LayerList project={project} />
          <section className="panel library compact-panel">
            <h2><GitBranch size={17} /> Snippets</h2>
            <p>{localLibrary.length} indexed · {snippets.length} jazz</p>
            <div className="proposal-actions">
              {snippets.map((snippet) => (
                <button key={snippet.id} aria-label={`Apply ${snippet.name}`} title={snippet.name} onClick={() => setProject(applySnippet(project, snippet.id))}>
                  <Sparkles size={16} />
                </button>
              ))}
            </div>
          </section>
        </aside>

        <section className="center-workspace">
          <div className="clip-header">
            <div>
              <h2><Music2 size={17} /> Track Workspace</h2>
              <p>{activeArtifact ? `${activeArtifact.filename} · ${(activeArtifact.size_bytes / 1024).toFixed(1)} KB` : `${project.layers.length} score layers`}</p>
            </div>
            <div className={`clip-actions ${activeHelpTarget === "clip-actions" ? "help-target-active" : ""}`} data-help-target="clip-actions">
              <select className="profile-select" aria-label="Audio transcription profile" value={transcriptionProfile} onChange={(event) => setTranscriptionProfile(event.target.value as TranscriptionProfile)}>
                <option value="piano">Piano</option>
                <option value="solo">Solo instrument</option>
                <option value="mixed">Mixed arrangement</option>
              </select>
              <button aria-label="Analyze selected audio" disabled={!activeArtifactIsMlArtifact} onClick={() => void submitMlJob("analysis")} title="Analyze"><Scan size={16} /></button>
              <button aria-label="Separate selected audio" disabled={!activeArtifactIsMlArtifact || transcriptionProfile === "mixed"} onClick={() => void submitMlJob("separation")} title="Separate stems"><Radio size={16} /></button>
              <button aria-label="Transcribe selected audio" disabled={!activeArtifactIsMlArtifact} onClick={() => void submitMlJob("transcription")} title="Transcribe"><Music2 size={16} /></button>
            </div>
          </div>

          <section className={`panel piano main-roll ${activeHelpTarget === "piano-roll" ? "help-target-active" : ""}`} data-help-target="piano-roll">
            <div className="roll-toolbar">
              <span>{activeSelections.length} selected</span>
              <button aria-label="Duplicate piano-roll selection" disabled={activeSelections.length === 0} onClick={duplicateSelection} title="Duplicate"><Copy size={16} /></button>
              <button aria-label="Quantize piano-roll selection" disabled={activeSelections.length === 0} onClick={quantizeSelection} title="Quantize"><Magnet size={16} /></button>
              <button aria-label="Marquee select mode" className={rollMode === "marquee" ? "active" : ""} onClick={() => setRollMode(rollMode === "marquee" ? "draw" : "marquee")} title="Marquee"><Scan size={16} /></button>
              <button aria-label="Loop region mode" className={rollMode === "loop" ? "active" : ""} onClick={() => setRollMode(rollMode === "loop" ? "draw" : "loop")} title="Loop">Loop</button>
              <button aria-label="Crop to loop" onClick={cropToLoop} title="Crop to loop">Crop</button>
              <button aria-label="Record loop take" onClick={commitLoopTake} title="Record loop take"><Radio size={16} /></button>
              <button aria-label="Zoom out piano roll" onClick={() => setRollZoom((value) => Math.max(12, value - 8))} title="Zoom out"><Minus size={16} /></button>
              <button aria-label="Zoom in piano roll" onClick={() => setRollZoom((value) => Math.min(96, value + 8))} title="Zoom in"><Plus size={16} /></button>
            </div>
            <p className="loop-readout">{rollMode} · {rollTimeline.endBeat} beats · {rollTimeline.pixelsPerBeat}px/beat · loop {loopRegion.startBeat}-{loopRegion.endBeat}{marqueeStart ? ` · marquee from ${marqueeStart.pitch}@${marqueeStart.beat}` : ""}</p>
            <div ref={rollGridRef} className="roll-grid" onMouseDown={startLoopAtPointer} onClick={drawNoteAtPointer} onPointerMove={moveDraggedNote} onPointerUp={endDragNote} onPointerCancel={endDragNote}>
              <div className="roll-content" style={{ width: `${rollTimeline.widthPx}px` }}>
                {rollRuler.map((beat) => <span key={beat} className="roll-ruler-mark" style={{ left: `${beat * rollTimeline.pixelsPerBeat}px` }}>{beat}</span>)}
              {pianoRoll.map((note) => {
                const geometry = rollNoteGeometry(note, rollPitchLanes, rollTimeline);
                return (
                <button
                  key={`${note.layerId}-${note.id}`}
                  className={`roll-note ${note.provenance} ${note.confidence !== undefined && note.confidence < 0.85 ? "low-confidence" : ""} ${activeSelections.some((selection) => selection.layerId === note.layerId && selection.eventId === note.id) ? "selected" : ""}`}
                  style={{ left: `${geometry.leftPx}px`, top: `${geometry.topPct}%`, width: `${geometry.widthPx}px` }}
                  aria-label={`Edit ${note.pitch} in ${note.layerId}`}
                  onPointerDown={(event) => beginDragNote(event, { layerId: note.layerId, eventId: note.id })}
                  onClick={(event) => selectFromRoll({ layerId: note.layerId, eventId: note.id }, event.shiftKey)}
                  title={`${note.pitch} · ${note.provenance}${note.confidence !== undefined ? ` · confidence ${note.confidence.toFixed(2)}` : ""}`}
                >
                  <span className="roll-note-label">{note.pitch}</span>
                  <span className="roll-resize-handle" aria-hidden="true" />
                </button>
                );
              })}
              </div>
            </div>
          </section>
        </section>

        <aside className="inspector-pane">
          <ProposalPanel proposal={proposal} onAccept={accept} onReject={reject} helpActive={activeHelpTarget === "proposal-review"} />
          <section className="panel provenance compact-panel">
            <h2><GitBranch size={17} /> AI Review</h2>
            <div className="provenance-grid">
              {Object.entries(provenance).map(([key, value]) => (
                <div key={key}><span>{key}</span><strong>{value}</strong></div>
              ))}
            </div>
            <p>Review queue: {queue.length} · Glicol: {glicolCapabilities().summary}</p>
          </section>
          <section className="panel jobs compact-panel">
            <h2><AlertCircle size={17} /> Jobs</h2>
            {mlJobs.length === 0 ? <div className="empty compact">No ML jobs</div> : mlJobs.slice(0, 5).map((job) => (
              <div className={`job-row ${job.status}`} key={job.id}>
                <b>{job.kind}</b>
                <span>{job.status} · {job.progress_pct}%</span>
                {job.outputs.error ? <small>{String(job.outputs.error)}</small> : <small>{job.adapter}</small>}
              </div>
            ))}
          </section>
        </aside>
      </section>

      <section className="detail-view">
        <nav className={`detail-tabs ${activeHelpTarget === "detail-tabs" ? "help-target-active" : ""}`} data-help-target="detail-tabs">
          {(["audio", "notes", "analysis", "code", "notation"] as DetailTab[]).map((tab) => (
            <button key={tab} className={detailTab === tab ? "active" : ""} onClick={() => setDetailTab(tab)}>{tab}</button>
          ))}
        </nav>

        {detailTab === "audio" ? (
          <section className="detail-grid">
            <section className={`panel routing ${activeHelpTarget === "audio-playback" ? "help-target-active" : ""}`} data-help-target="audio-playback">
              <h2><FileAudio size={17} /> Audio Clip</h2>
              <p>{activeArtifact ? `${activeArtifact.title ?? activeArtifact.filename} · ${activeArtifact.profile ?? transcriptionProfile} · ${activeArtifact.provenance ?? "local upload"} · ${(activeArtifact.size_bytes / 1024).toFixed(1)} KB` : "No selected import"}</p>
              {activeArtifact ? <audio className="native-audio" controls src={artifactAudioSrc(activeArtifact)} preload="metadata" /> : null}
              <pre>{JSON.stringify({ activeArtifact, latestAnalysisJob, latestTranscriptionJob }, null, 2)}</pre>
            </section>
            <section className={`panel routing ${activeHelpTarget === "code-export" ? "help-target-active" : ""}`} data-help-target="code-export">
              <h2><Radio size={17} /> Output Routing & Render</h2>
              <div className="routing-grid">
                <div><span>WebMIDI</span><strong>{routingPlan.webMidi.length} route(s)</strong><small>{routingPlan.webMidi.map((route) => `${route.layerId}: ch ${route.channel}`).join(" · ")}</small></div>
                <div><span>OSC</span><strong>{routingPlan.osc.length} route(s)</strong><small>{routingPlan.osc.map((route) => route.address).join(" · ")}</small></div>
                <div><span>MIDI In</span><strong>{midiCapturePreview.importedCount} preview note</strong><small>target {midiCapturePreview.layerId} · snap {snapResolution}</small></div>
                <div><span>Loop Take</span><strong>{loopTakePreview.take.eventIds.length} note(s)</strong><small>{loopTakePreview.take.loopId}</small></div>
                <div><span>WAV</span><strong>{wavArtifact?.bytes?.toLocaleString() ?? "0"} bytes</strong>{wavArtifact ? <a className="icon-link" href={`data:audio/wav;base64,${wavArtifact.content}`} download="preview.wav">Download preview</a> : null}</div>
              </div>
            </section>
          </section>
        ) : null}

        {detailTab === "notes" ? (
          <section className="detail-grid">
            <NoteEditor project={project} selection={selectedNote} onSelect={selectOnly} onChangeProject={commitProject} selectedCount={activeSelections.length} onDuplicate={duplicateSelection} onQuantize={quantizeSelection} snapResolution={snapResolution} onSnapResolutionChange={setSnapResolution} canUndo={undoStack.length > 0} canRedo={redoStack.length > 0} onUndo={undoEdit} onRedo={redoEdit} />
            <section className="panel automation">
              <h2><SlidersHorizontal size={17} /> Velocity & Automation</h2>
              <div className="automation-actions">
                <button aria-label="Apply rising velocity ramp" disabled={activeSelections.length === 0} onClick={() => applyVelocityShape(0.28, 0.94)} title="Rising velocity"><SlidersHorizontal size={16} /></button>
                <button aria-label="Apply falling velocity ramp" disabled={activeSelections.length === 0} onClick={() => applyVelocityShape(0.94, 0.28)} title="Falling velocity"><Magnet size={16} /></button>
              </div>
              <div className="velocity-lane">{velocityLane.length > 0 ? velocityLane.map((point) => <span key={`${point.layerId}-${point.eventId}`} className="velocity-point" style={{ left: `${Math.min(point.beat * 6, 96)}%`, height: `${Math.max(8, point.velocity * 72)}px` }} title={`${point.eventId} velocity ${point.velocity.toFixed(2)}`} />) : <div className="empty compact">Select notes for velocity lane</div>}</div>
              <div className="automation-lane">{automationLane.points.map((point) => <span key={`${point.beat}-${point.value}`} className="automation-point" style={{ left: `${Math.min(point.beat * 6, 96)}%`, bottom: `${Math.max(0, point.value * 80)}%` }} title={`${automationLane.parameter} ${point.value.toFixed(2)} @ ${point.beat}`} />)}</div>
              <p className="loop-readout">{automationLane.id} · beat 2 = {automationProbe.toFixed(2)} · +{recordedAutomationPreview.addedPointCount} captured</p>
            </section>
          </section>
        ) : null}

        {detailTab === "analysis" ? (
          <section className="detail-grid">
            <section className="panel tutor">
              <h2><Sparkles size={17} /> Analysis</h2>
              <p>{harmony.critique} {harmony.chords.map((chord) => `${chord.symbol}=${chord.functionLabel}`).join(", ")}</p>
              <pre>{JSON.stringify(analysisResult ?? { bpm: project.bpm, key: project.key, sections: project.sections }, null, 2)}</pre>
            </section>
            <section className="panel generation">
              <h2><Sparkles size={17} /> Controlled Generation</h2>
              <p>Undo node: {historyNode.eventCount} events · branch {gitCommitPlan.branch} plans {gitCommitPlan.files.length} artifact(s).</p>
              <div className="proposal-actions">
                <button aria-label="Generate reviewed answer" onClick={() => setProposal(createProposal(project, "Review a generated bass answer before applying it.", "bass", variants[0]?.events.map((event) => `${event.kind}:${event.id}@${event.startBeat}`).join("\n") ?? "No variant available"))}><Sparkles size={16} /></button>
                <button aria-label="Refine bass quietly" onClick={() => setProposal(createProposal(project, "Review a bass refinement before applying it.", "bass", "halve velocity and add 55 percent swing as a pending diff"))}><SlidersHorizontal size={16} /></button>
              </div>
            </section>
          </section>
        ) : null}

        {detailTab === "code" ? (
          <section className="detail-grid">
            <section className={`panel code ${activeHelpTarget === "code-export" ? "help-target-active" : ""}`} data-help-target="code-export"><h2><Music2 size={17} /> Generated Pattern Code</h2><pre>{compiled.code}</pre></section>
            <section className="panel exchange"><h2><GitBranch size={17} /> Export Bundle</h2><p>{artifactExport.manifest.files.length} artifact(s) · {midiArtifacts.length} MIDI · {notationSummary.anchorCount} anchors · {extractedProgression.name}</p><pre>{bundle.midiLikeCsv.split("\n").slice(0, 8).join("\n")}</pre></section>
          </section>
        ) : null}

        {detailTab === "notation" ? <NotationPanel project={project} anchors={notationAnchors} onSelect={selectOnly} onEdit={editFromNotation} /> : null}
      </section>

      <HelpDrawer
        open={helpOpen}
        mode={helpMode}
        tutorialState={tutorialState}
        wikiState={wikiState}
        onClose={() => setHelpOpen(false)}
        onModeChange={setHelpMode}
        onTutorialStateChange={setTutorialState}
        onWikiStateChange={setWikiState}
      />
    </main>
  );
}
