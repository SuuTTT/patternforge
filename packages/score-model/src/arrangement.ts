import type { ScoreEvent, ScoreProject } from "./index";

export type ArrangementTrick = {
  id: string;
  name: string;
  targetLayerId: string;
  style: "groove" | "harmony" | "texture" | "form";
  recipe: "bass-answer" | "chord-color" | "hat-fill" | "pedal" | "countermelody" | "drop-2" | "register-split" | "tension-curve" | "drum-fill" | "ostinato";
  description: string;
};

export const arrangementTricks: ArrangementTrick[] = [
  {
    id: "call-response-bass",
    name: "Call-response bass answer",
    targetLayerId: "bass",
    style: "groove",
    recipe: "bass-answer",
    description: "Adds a two-note answer after the existing bass call without changing the human phrase."
  },
  {
    id: "backdoor-turnaround",
    name: "Backdoor turnaround",
    targetLayerId: "chords",
    style: "harmony",
    recipe: "chord-color",
    description: "Sketches a iv7 to bVII7 color as unreviewed harmony for the cadence."
  },
  {
    id: "ghost-hat-lift",
    name: "Ghost hat lift",
    targetLayerId: "drums",
    style: "texture",
    recipe: "hat-fill",
    description: "Adds quiet offbeat hats that lift the second half of the section."
  },
  {
    id: "pedal-point-a",
    name: "Pedal point anchor",
    targetLayerId: "bass",
    style: "harmony",
    recipe: "pedal",
    description: "Pins a low pedal tone while upper harmony changes create tension."
  },
  {
    id: "countermelody-flute",
    name: "Answering countermelody",
    targetLayerId: "bass",
    style: "texture",
    recipe: "countermelody",
    description: "Places a light answering line in the gaps between the main phrase."
  },
  {
    id: "drop-two-voicing",
    name: "Drop-2 voicing sketch",
    targetLayerId: "chords",
    style: "harmony",
    recipe: "drop-2",
    description: "Moves one chord tone down an octave to open the voicing."
  },
  {
    id: "register-separation",
    name: "Register separation",
    targetLayerId: "chords",
    style: "texture",
    recipe: "register-split",
    description: "Separates low support and high color tones to reduce masking."
  },
  {
    id: "tension-curve-rise",
    name: "Tension curve rise",
    targetLayerId: "chords",
    style: "form",
    recipe: "tension-curve",
    description: "Adds a gentle harmonic lift across the phrase."
  },
  {
    id: "section-boundary-fill",
    name: "Section-boundary fill",
    targetLayerId: "drums",
    style: "form",
    recipe: "drum-fill",
    description: "Adds a compact drum pickup into the next section."
  },
  {
    id: "verse-thinning",
    name: "Verse thinning",
    targetLayerId: "drums",
    style: "texture",
    recipe: "hat-fill",
    description: "Uses sparse quiet hits to imply motion while leaving space."
  },
  {
    id: "ostinato-cell",
    name: "Ostinato cell",
    targetLayerId: "bass",
    style: "groove",
    recipe: "ostinato",
    description: "Repeats a short cell so later variation is easy to hear."
  },
  {
    id: "question-answer-phrase",
    name: "Question-answer phrase",
    targetLayerId: "bass",
    style: "groove",
    recipe: "bass-answer",
    description: "Adds a second phrase that resolves the contour of the first."
  },
  {
    id: "modal-borrowed-iv",
    name: "Borrowed iv color",
    targetLayerId: "chords",
    style: "harmony",
    recipe: "chord-color",
    description: "Uses a minor iv color for a darker cadence option."
  },
  {
    id: "upper-structure-color",
    name: "Upper-structure color",
    targetLayerId: "chords",
    style: "harmony",
    recipe: "tension-curve",
    description: "Adds a bright extension without densifying every beat."
  },
  {
    id: "drum-answer-fill",
    name: "Drum answer fill",
    targetLayerId: "drums",
    style: "groove",
    recipe: "drum-fill",
    description: "Replies to a melodic gap with a short rhythmic fill."
  },
  {
    id: "high-hat-shimmer",
    name: "High-hat shimmer",
    targetLayerId: "drums",
    style: "texture",
    recipe: "hat-fill",
    description: "Adds low-velocity shimmer notes for lift without clutter."
  },
  {
    id: "low-octave-doubling",
    name: "Low octave doubling",
    targetLayerId: "bass",
    style: "texture",
    recipe: "pedal",
    description: "Doubles a structural tone lower for weight at the phrase start."
  },
  {
    id: "bridge-lift",
    name: "Bridge lift",
    targetLayerId: "chords",
    style: "form",
    recipe: "tension-curve",
    description: "Creates a mild lift that can mark a bridge or B section."
  },
  {
    id: "comping-anticipation",
    name: "Comping anticipation",
    targetLayerId: "chords",
    style: "groove",
    recipe: "drop-2",
    description: "Places chord hits slightly ahead of structural beats."
  },
  {
    id: "final-tag",
    name: "Final tag",
    targetLayerId: "bass",
    style: "form",
    recipe: "ostinato",
    description: "Repeats a compact tag that can close the loop or cue an ending."
  }
];

export function listArrangementTricks() {
  return arrangementTricks.map((trick) => ({ ...trick }));
}

export function applyArrangementTrick(project: ScoreProject, trickId: string): ScoreProject {
  const trick = arrangementTricks.find((item) => item.id === trickId);
  if (!trick) {
    throw new Error(`Unknown arrangement trick: ${trickId}`);
  }
  const target = project.layers.find((layer) => layer.id === trick.targetLayerId);
  if (!target) {
    throw new Error(`Arrangement target layer is missing: ${trick.targetLayerId}`);
  }
  return {
    ...project,
    layers: project.layers.map((layer) =>
      layer.id === trick.targetLayerId
        ? { ...layer, events: [...layer.events, ...eventsForTrick(trick)] }
        : layer
    )
  };
}

export function arrangementTrickLesson(trickId: string) {
  const trick = arrangementTricks.find((item) => item.id === trickId);
  if (!trick) {
    throw new Error(`Unknown arrangement trick: ${trickId}`);
  }
  return {
    title: trick.name,
    concept: trick.description,
    reviewRule: "All events created by arrangement tricks remain ai-unreviewed until the user accepts or edits them."
  };
}

function eventsForTrick(trick: ArrangementTrick): ScoreEvent[] {
  if (trick.recipe === "chord-color") {
    return [
      chordEvent(`${trick.id}-fm7`, "Fm7", 8, 2),
      chordEvent(`${trick.id}-bb7`, "Bb7", 10, 2)
    ];
  }
  if (trick.recipe === "hat-fill") {
    return [
      noteEvent(`${trick.id}-hat-1`, "F#2", 8.5, 0.25, 0.28),
      noteEvent(`${trick.id}-hat-2`, "F#2", 10.5, 0.25, 0.25)
    ];
  }
  if (trick.recipe === "pedal") {
    return [noteEvent(`${trick.id}-pedal-a`, "A2", 8, 4, 0.56)];
  }
  if (trick.recipe === "countermelody") {
    return [noteEvent(`${trick.id}-line-1`, "C4", 8.5, 0.5, 0.5), noteEvent(`${trick.id}-line-2`, "D4", 9.5, 0.5, 0.46)];
  }
  if (trick.recipe === "drop-2") {
    return [chordEvent(`${trick.id}-am9`, "Am9", 8, 2), chordEvent(`${trick.id}-d9`, "D9", 10, 2)];
  }
  if (trick.recipe === "register-split") {
    return [noteEvent(`${trick.id}-low`, "A2", 8, 2, 0.45), noteEvent(`${trick.id}-high`, "E4", 8, 2, 0.38)];
  }
  if (trick.recipe === "tension-curve") {
    return [chordEvent(`${trick.id}-fmaj7`, "Fmaj7", 8, 2), chordEvent(`${trick.id}-g9`, "G9", 10, 2)];
  }
  if (trick.recipe === "drum-fill") {
    return [noteEvent(`${trick.id}-snare`, "D2", 11, 0.25, 0.55), noteEvent(`${trick.id}-hat`, "F#2", 11.5, 0.25, 0.42)];
  }
  if (trick.recipe === "ostinato") {
    return [noteEvent(`${trick.id}-ost-1`, "A2", 8, 0.5, 0.6), noteEvent(`${trick.id}-ost-2`, "E3", 9, 0.5, 0.52)];
  }
  return [noteEvent(`${trick.id}-a`, "C3", 8, 0.75, 0.62), noteEvent(`${trick.id}-b`, "E3", 10, 0.75, 0.58)];
}

function noteEvent(
  id: string,
  pitch: string,
  startBeat: number,
  durationBeats: number,
  velocity: number
): ScoreEvent {
  return { kind: "note", id, pitch, startBeat, durationBeats, velocity, provenance: "ai-unreviewed" };
}

function chordEvent(id: string, symbol: string, startBeat: number, durationBeats: number): ScoreEvent {
  return { kind: "chord", id, symbol, startBeat, durationBeats, provenance: "ai-unreviewed" };
}
