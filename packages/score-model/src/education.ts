import { analyzeHarmony, toPianoRoll } from "./theory";
import type { ScoreProject } from "./index";

export type LessonDepth = "beginner" | "intermediate" | "advanced";

export type TheoryLesson = {
  title: string;
  depth: LessonDepth;
  groundedBars: [number, number];
  claims: string[];
  playableVariants: Array<{
    label: string;
    targetLayerId: string;
    code: string;
    rationale: string;
  }>;
};

export type CritiqueReport = {
  harmony: string[];
  melodyContour: string[];
  rhythm: string[];
  arrangement: string[];
  dimensions: CritiqueDimension[];
  findings: CritiqueFinding[];
  suggestedEdits: Array<{
    label: string;
    targetLayerId: string;
    barRange: [number, number];
    suggestedEdit: {
      events: Array<{ kind: "note"; pitch: string; startBeat: number; durationBeats: number; velocity: number }>;
    };
    accepted: false;
  }>;
};

export type CritiqueDimension = "harmony" | "melody" | "rhythm" | "arrangement" | "form";

export type CritiqueFinding = {
  id: string;
  dimension: CritiqueDimension;
  barRange: [number, number];
  severity: "observation" | "suggestion" | "issue";
  text: string;
  suggestedEdit?: {
    label: string;
    targetLayerId: string;
    events: Array<{ kind: "note"; pitch: string; startBeat: number; durationBeats: number; velocity: number }>;
  };
};

export type PracticeExercise = {
  instrument: "piano" | "trumpet-bb" | "flute";
  sourceLayerId: string;
  tempoPct: number;
  loopBeats: [number, number];
  instructions: string[];
};

export type CurriculumPredicate =
  | "has_root_third_fifth"
  | "uses_seventh_chord"
  | "has_stepwise_motion"
  | "has_reviewed_ai_material";

export type CurriculumLesson = {
  id: string;
  title: string;
  sequence: number;
  topic: "intervals" | "triads" | "sevenths" | "functional-harmony" | "voice-leading" | "reharmonization";
  explanation: string;
  exercise: {
    prompt: string;
    targetLayerId: string;
    predicates: CurriculumPredicate[];
  };
};

export type CurriculumCheck = {
  lessonId: string;
  passed: boolean;
  results: Array<{
    predicate: CurriculumPredicate;
    passed: boolean;
    feedback: string;
  }>;
};

export const curriculumLessons: CurriculumLesson[] = [
  {
    id: "intervals-motion",
    title: "Intervals as melodic motion",
    sequence: 1,
    topic: "intervals",
    explanation: "Shape a line with mostly stepwise motion before adding wider leaps.",
    exercise: {
      prompt: "Create a short line where adjacent notes move by step at least once.",
      targetLayerId: "bass",
      predicates: ["has_stepwise_motion"]
    }
  },
  {
    id: "triad-shell",
    title: "Triad shell",
    sequence: 2,
    topic: "triads",
    explanation: "Use root, third, and fifth to make the harmony audible before adding color tones.",
    exercise: {
      prompt: "Write a layer containing root, third, and fifth pitch classes.",
      targetLayerId: "chords",
      predicates: ["has_root_third_fifth"]
    }
  },
  {
    id: "seventh-color",
    title: "Seventh-chord color",
    sequence: 3,
    topic: "sevenths",
    explanation: "A seventh chord adds direction without forcing a dense voicing.",
    exercise: {
      prompt: "Include at least one seventh chord and review any AI-generated material.",
      targetLayerId: "chords",
      predicates: ["uses_seventh_chord", "has_reviewed_ai_material"]
    }
  }
];

export function createTheoryLesson(
  project: ScoreProject,
  depth: LessonDepth,
  bars: [number, number]
): TheoryLesson {
  const harmony = analyzeHarmony(project);
  return {
    title: `${project.key} harmony in ${project.title}`,
    depth,
    groundedBars: bars,
    claims: harmony.chords.map(
      (chord) => `${chord.symbol} at beat ${chord.beat} functions as ${chord.functionLabel}`
    ),
    playableVariants: [
      {
        label: "Backdoor color",
        targetLayerId: "chords",
        code: "chord(\"Am7 Fmaj7 Bb9 E7\").slow(4)",
        rationale: "Adds a dominant-color approach while preserving the minor tonic."
      },
      {
        label: "Sparse bass answer",
        targetLayerId: "bass",
        code: "n(\"0 ~ 7 5\").s(\"sawtooth\").slow(2)",
        rationale: "Leaves rhythmic space for the existing melody and drums."
      }
    ]
  };
}

export function critiqueComposition(
  project: ScoreProject,
  dimensions: CritiqueDimension[] = ["harmony", "melody", "rhythm", "arrangement", "form"]
): CritiqueReport {
  const harmony = analyzeHarmony(project);
  const notes = toPianoRoll(project);
  const hasContour = new Set(notes.map((note) => note.pitch)).size > 2;
  const maxBar = Math.max(1, Math.ceil(Math.max(...project.sections.map((section) => section.endBeat), 4) / 4));
  const findings = [
    {
      id: "harmony-context",
      dimension: "harmony" as const,
      barRange: [1, Math.min(2, maxBar)] as [number, number],
      severity: harmony.chords.length ? "observation" as const : "issue" as const,
      text: harmony.chords.length
        ? `${harmony.chords.length} chord events provide enough context for substitutions.`
        : "Add a chord layer before requesting harmonic substitutions."
    },
    {
      id: "melody-contour",
      dimension: "melody" as const,
      barRange: [1, maxBar] as [number, number],
      severity: hasContour ? "observation" as const : "suggestion" as const,
      text: hasContour
        ? "Pitch contour has contrast; preserve the strongest motif before adding AI material."
        : "Melody contour is narrow; consider a leap-and-response phrase.",
      suggestedEdit: hasContour
        ? undefined
        : {
            label: "Add leap-and-response phrase",
            targetLayerId: project.layers.find((layer) => layer.events.some((event) => event.kind === "note"))?.id ?? project.layers[0].id,
            events: [{ kind: "note" as const, pitch: "C4", startBeat: 4, durationBeats: 1, velocity: 0.68 }]
          }
    },
    {
      id: "rhythm-syncopation",
      dimension: "rhythm" as const,
      barRange: [1, maxBar] as [number, number],
      severity: "suggestion" as const,
      text: "Current layers are grid-aligned; introduce one syncopated answer as a reviewed variant.",
      suggestedEdit: {
        label: "Add sparse counterline",
        targetLayerId: "bass",
        events: [{ kind: "note" as const, pitch: "C3", startBeat: 6.5, durationBeats: 0.5, velocity: 0.61 }]
      }
    },
    {
      id: "arrangement-density",
      dimension: "arrangement" as const,
      barRange: [1, maxBar] as [number, number],
      severity: "observation" as const,
      text: `${project.layers.length} layers are present; mute/solo checks can guide density decisions.`
    }
  ].filter((finding) => dimensions.includes(finding.dimension));
  const suggestedEdits = findings
    .filter((finding) => finding.suggestedEdit)
    .map((finding) => ({
      label: finding.suggestedEdit!.label,
      targetLayerId: finding.suggestedEdit!.targetLayerId,
      barRange: finding.barRange,
      suggestedEdit: { events: finding.suggestedEdit!.events },
      accepted: false as const
    }));
  return {
    harmony: findings.filter((finding) => finding.dimension === "harmony").map((finding) => finding.text),
    melodyContour: findings.filter((finding) => finding.dimension === "melody").map((finding) => finding.text),
    rhythm: findings.filter((finding) => finding.dimension === "rhythm").map((finding) => finding.text),
    arrangement: findings.filter((finding) => finding.dimension === "arrangement").map((finding) => finding.text),
    dimensions,
    findings,
    suggestedEdits
  };
}

export function createPracticeExercise(
  project: ScoreProject,
  instrument: PracticeExercise["instrument"],
  sourceLayerId: string
): PracticeExercise {
  const layer = project.layers.find((item) => item.id === sourceLayerId);
  return {
    instrument,
    sourceLayerId,
    tempoPct: instrument === "trumpet-bb" ? 70 : 80,
    loopBeats: [0, Math.min(8, project.sections[0]?.endBeat ?? 8)],
    instructions: [
      `Practice ${layer?.name ?? sourceLayerId} slowly with click.`,
      instrument === "trumpet-bb" ? "Transpose concert material up a whole step for B-flat trumpet." : "Keep articulation even.",
      "Record one pass, then compare against the generated score model."
    ]
  };
}

export function listCurriculumLessons(): CurriculumLesson[] {
  return curriculumLessons.map((lesson) => ({
    ...lesson,
    exercise: { ...lesson.exercise, predicates: [...lesson.exercise.predicates] }
  }));
}

export function checkCurriculumExercise(project: ScoreProject, lessonId: string): CurriculumCheck {
  const lesson = curriculumLessons.find((item) => item.id === lessonId);
  if (!lesson) {
    throw new Error(`Unknown lesson: ${lessonId}`);
  }
  const results = lesson.exercise.predicates.map((predicate) => {
    const passed = runPredicate(project, lesson.exercise.targetLayerId, predicate);
    return {
      predicate,
      passed,
      feedback: predicateFeedback(predicate, passed)
    };
  });
  return {
    lessonId,
    passed: results.every((item) => item.passed),
    results
  };
}

function runPredicate(project: ScoreProject, layerId: string, predicate: CurriculumPredicate): boolean {
  const layer = project.layers.find((item) => item.id === layerId);
  const events = layer?.events ?? [];
  if (predicate === "has_root_third_fifth") {
    const pitchClasses = new Set(
      events.filter((event) => event.kind === "note").map((event) => event.pitch.replace(/[#b]?\d+$/, ""))
    );
    return ["A", "C", "E"].every((pitch) => pitchClasses.has(pitch));
  }
  if (predicate === "uses_seventh_chord") {
    return events.some((event) => event.kind === "chord" && /7|maj7|min7|m7/i.test(event.symbol));
  }
  if (predicate === "has_stepwise_motion") {
    const midi = events
      .filter((event) => event.kind === "note")
      .sort((a, b) => a.startBeat - b.startBeat)
      .map((event) => pitchToMidi(event.pitch));
    return midi.some((value, index) => index > 0 && Math.abs(value - midi[index - 1]) <= 2);
  }
  return events.some((event) => event.provenance === "ai-accepted" || event.provenance === "ai-edited");
}

function predicateFeedback(predicate: CurriculumPredicate, passed: boolean): string {
  if (passed) {
    return `${predicate} passed`;
  }
  const feedback: Record<CurriculumPredicate, string> = {
    has_root_third_fifth: "Add A, C, and E pitch classes to outline the triad shell.",
    uses_seventh_chord: "Add or keep a chord symbol with a seventh, such as Am7 or Fmaj7.",
    has_stepwise_motion: "Add two adjacent notes that move by a whole step or half step.",
    has_reviewed_ai_material: "Accept or edit at least one AI-generated event before completing this lesson."
  };
  return feedback[predicate];
}

function pitchToMidi(pitch: string): number {
  const match = pitch.match(/^([A-G])([#b]?)(-?\d+)$/);
  if (!match) {
    return Number.NaN;
  }
  const semitone: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (Number(match[3]) + 1) * 12 + semitone[match[1]] + accidental;
}
