export type TutorialTarget =
  | "browser-import"
  | "clip-list"
  | "clip-actions"
  | "detail-tabs"
  | "audio-playback"
  | "piano-roll"
  | "proposal-review"
  | "code-export";

export type TutorialStep = {
  id: string;
  title: string;
  instruction: string;
  target: TutorialTarget;
  detailTab?: "audio" | "notes" | "analysis" | "code" | "notation";
  wikiSlug: string;
};

export type TutorialState = {
  index: number;
  completed: boolean;
};

export type TutorialView = {
  step: TutorialStep;
  index: number;
  total: number;
  progressLabel: string;
  canPrevious: boolean;
  canNext: boolean;
  done: boolean;
};

export const tutorialSteps: TutorialStep[] = [
  {
    id: "orient-import",
    title: "Find Browser and import audio",
    instruction: "Use Browser import to add a WAV, MP3, M4A, FLAC, or OGG clip. Import creates a local artifact but this tutorial does not upload anything for you.",
    target: "browser-import",
    detailTab: "audio",
    wikiSlug: "audio-import-privacy"
  },
  {
    id: "select-play-original",
    title: "Select a clip and play original audio",
    instruction: "Select an imported clip in Browser, then use the Audio tab player to hear the source recording before changing the score.",
    target: "audio-playback",
    detailTab: "audio",
    wikiSlug: "audio-playback"
  },
  {
    id: "analyze-clip",
    title: "Analyze tempo, key, chords, and sections",
    instruction: "The Analyze action queues a local baseline job for the selected clip. Completed results can update tempo, key, chord events, and sections.",
    target: "clip-actions",
    detailTab: "analysis",
    wikiSlug: "analysis"
  },
  {
    id: "transcribe-clip",
    title: "Transcribe to editable notes and MIDI",
    instruction: "Transcribe runs Basic Pitch locally on CPU and adds returned notes as a new editable layer when the job completes.",
    target: "clip-actions",
    detailTab: "notes",
    wikiSlug: "basic-pitch-transcription"
  },
  {
    id: "edit-piano-roll",
    title: "Correct notes in the piano roll",
    instruction: "Select, drag, resize, delete, duplicate, and quantize notes. Low-confidence notes are flagged; confidence is an amplitude proxy, not a probability.",
    target: "piano-roll",
    detailTab: "notes",
    wikiSlug: "piano-roll"
  },
  {
    id: "review-proposals",
    title: "Review AI proposals before acceptance",
    instruction: "Generated edits appear in the AI Proposal Queue. Accept and reject are explicit actions; the tutorial never applies a proposal automatically.",
    target: "proposal-review",
    detailTab: "analysis",
    wikiSlug: "ai-proposal-review"
  },
  {
    id: "export-limitations",
    title: "Export, playback, and limitations",
    instruction: "Use Code and Audio details to inspect generated pattern code, MIDI-like exports, and preview renders. CPU stem separation is still unavailable and fails honestly.",
    target: "code-export",
    detailTab: "code",
    wikiSlug: "models-limitations"
  }
];

export function clampTutorialIndex(index: number, total = tutorialSteps.length): number {
  return Math.min(Math.max(0, Math.trunc(index)), Math.max(0, total - 1));
}

export function tutorialView(state: TutorialState, steps: TutorialStep[] = tutorialSteps): TutorialView {
  const index = clampTutorialIndex(state.index, steps.length);
  return {
    step: steps[index],
    index,
    total: steps.length,
    progressLabel: `${index + 1} / ${steps.length}`,
    canPrevious: index > 0,
    canNext: index < steps.length - 1,
    done: state.completed
  };
}

export function previousTutorialStep(state: TutorialState, steps: TutorialStep[] = tutorialSteps): TutorialState {
  return { ...state, index: clampTutorialIndex(state.index - 1, steps.length) };
}

export function nextTutorialStep(state: TutorialState, steps: TutorialStep[] = tutorialSteps): TutorialState {
  const index = clampTutorialIndex(state.index, steps.length);
  if (index >= steps.length - 1) return { index, completed: true };
  return { index: index + 1, completed: false };
}

export function restartTutorial(): TutorialState {
  return { index: 0, completed: false };
}

export function tutorialWikiSlug(stepId: string, steps: TutorialStep[] = tutorialSteps): string | undefined {
  return steps.find((step) => step.id === stepId)?.wikiSlug;
}

export const tutorialCompletionStorageKey = "patternforge.help.tutorial.completed";
