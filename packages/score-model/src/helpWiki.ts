export type WikiSection = {
  heading: string;
  body: string;
};

export type WikiEntry = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  keywords: string[];
  sections: WikiSection[];
};

export type WikiSearchState = {
  query: string;
  categories: string[];
  selectedSlug?: string;
};

export type WikiSearchResult = {
  entries: WikiEntry[];
  selected: WikiEntry | undefined;
  categories: string[];
  empty: boolean;
};

export const wikiEntries: WikiEntry[] = [
  {
    id: "quick-start",
    slug: "quick-start",
    title: "Quick Start",
    category: "Workflow",
    summary: "Import a clip, audition it, analyze it, transcribe notes, edit the score, then review exports or proposals.",
    keywords: ["start", "workflow", "browser", "detail", "clip"],
    sections: [
      { heading: "Basic loop", body: "Use Browser import to add local audio, select the clip, play the original in Audio, run Analysis, then Transcribe when you want editable MIDI notes." },
      { heading: "Review first", body: "AI proposals are queued as diffs. Accepting one is explicit; opening help or a tutorial step never applies music." }
    ]
  },
  {
    id: "audio-import-privacy",
    slug: "audio-import-privacy",
    title: "Audio Import & Privacy",
    category: "Audio",
    summary: "Uploads are managed local artifacts for the worker. They stay local unless a future cloud adapter is explicitly selected.",
    keywords: ["upload", "privacy", "local", "artifact", "ffmpeg"],
    sections: [
      { heading: "Local artifacts", body: "Imported audio is stored as a managed artifact and referenced by id. Jobs resolve that id instead of trusting arbitrary browser paths." },
      { heading: "Cloud policy", body: "Uploads remain local to the worker unless a future cloud adapter is explicitly selected for a job." }
    ]
  },
  {
    id: "audio-playback",
    slug: "audio-playback",
    title: "Audio Playback",
    category: "Audio",
    summary: "The Audio tab plays the selected imported clip through a native browser audio control.",
    keywords: ["audio", "play", "original", "clip", "transport"],
    sections: [
      { heading: "Original clip", body: "Select an import in Browser, open Audio, and use the embedded player to audition the source file without modifying the score." },
      { heading: "Score preview", body: "The top transport previews the current score layers through WebAudio. It is separate from original clip playback." }
    ]
  },
  {
    id: "analysis",
    slug: "analysis",
    title: "Analysis",
    category: "Models",
    summary: "Analysis estimates tempo, key, chords, and sections with a local practical baseline.",
    keywords: ["tempo", "key", "chords", "sections", "baseline"],
    sections: [
      { heading: "What it adds", body: "Completed analysis can attach tempo, key, chord events, and section markers to the project." },
      { heading: "Honesty", body: "Analysis is a local baseline, not Beat This, All-In-One, ChordFormer, or a release-grade music information retrieval stack." }
    ]
  },
  {
    id: "basic-pitch-transcription",
    slug: "basic-pitch-transcription",
    title: "Basic Pitch Transcription",
    category: "Models",
    summary: "Basic Pitch 0.4.0 runs locally on CPU TFLite in a Python 3.10 worker and returns editable note events plus MIDI.",
    keywords: ["transcribe", "basic pitch", "midi", "python", "tflite", "cpu"],
    sections: [
      { heading: "Runtime", body: "Basic Pitch 0.4.0 uses CPU TFLite in a Python 3.10 worker. It does not use CUDA in this milestone." },
      { heading: "Result", body: "Notes are added as a new editable layer when a transcription job returns note events." }
    ]
  },
  {
    id: "confidence-correction",
    slug: "confidence-correction",
    title: "Confidence & Correction",
    category: "Editing",
    summary: "Low confidence notes are visibly flagged; confidence is an amplitude proxy, not calibrated probability.",
    keywords: ["confidence", "correction", "low confidence", "probability", "amplitude"],
    sections: [
      { heading: "Meaning", body: "The current confidence value is a clipped Basic Pitch amplitude proxy, not a calibrated probability of correctness." },
      { heading: "Correction", body: "Select flagged notes and use drag, resize, velocity, delete, duplicate, and quantize controls to clean the transcription." }
    ]
  },
  {
    id: "piano-roll",
    slug: "piano-roll",
    title: "Piano Roll",
    category: "Editing",
    summary: "The piano roll supports selecting, drawing, dragging, resizing, deleting, duplicating, velocity edits, and quantizing notes.",
    keywords: ["notes", "drag", "delete", "quantize", "velocity", "marquee"],
    sections: [
      { heading: "Selection", body: "Click a note to select it, shift-click for multiple notes, or use marquee mode for range selection." },
      { heading: "Editing", body: "Drag the body to move a note, drag the right handle to resize, and use the detail Note Editor for pitch, start, length, velocity, undo, redo, and snap." }
    ]
  },
  {
    id: "ai-proposal-review",
    slug: "ai-proposal-review",
    title: "AI Proposal Review",
    category: "AI",
    summary: "Generated changes land in a proposal queue and must be accepted before they change the score.",
    keywords: ["ai", "proposal", "review", "accept", "reject", "diff"],
    sections: [
      { heading: "Diff first", body: "The proposal queue shows before and after text. Accept applies the proposal; Reject discards it." },
      { heading: "No silent edits", body: "Tutorial navigation and wiki links can reveal the queue but never accept a proposal automatically." }
    ]
  },
  {
    id: "notation",
    slug: "notation",
    title: "Notation",
    category: "Editing",
    summary: "Notation renders concert-pitch piano MusicXML from the score model with selectable anchors.",
    keywords: ["notation", "musicxml", "osmd", "concert", "piano"],
    sections: [
      { heading: "View", body: "The Notation tab renders the current score model through OpenSheetMusicDisplay when available." },
      { heading: "Anchors", body: "Anchor buttons select corresponding notes in the piano roll; notation editing is intentionally limited in this milestone." }
    ]
  },
  {
    id: "code-export",
    slug: "code-export",
    title: "Code/Export",
    category: "Export",
    summary: "The Code tab shows generated pattern code and export artifacts derived from the score model.",
    keywords: ["code", "export", "midi", "wav", "strudel", "bundle"],
    sections: [
      { heading: "Generated code", body: "Pattern code is a projection of the current score model, not the only source of musical truth." },
      { heading: "Exports", body: "Current export previews include MIDI-like data, MusicXML summaries, and a small WAV preview artifact." }
    ]
  },
  {
    id: "keyboard-shortcuts",
    slug: "keyboard-shortcuts",
    title: "Keyboard Shortcuts",
    category: "Workflow",
    summary: "Use ? for help, Escape to close help, standard undo/redo, duplicate, and delete when focus is not in a form field.",
    keywords: ["keyboard", "shortcuts", "escape", "undo", "delete", "duplicate"],
    sections: [
      { heading: "Help", body: "Press ? to open the help drawer. Press Escape to close it when focus is not inside an input, select, or textarea." },
      { heading: "Editor", body: "Use Ctrl/Cmd+Z for undo, Ctrl/Cmd+Y for redo, Ctrl/Cmd+D to duplicate selected notes, and Delete or Backspace to remove selected notes." }
    ]
  },
  {
    id: "models-limitations",
    slug: "models-limitations",
    title: "Models & Limitations",
    category: "Models",
    summary: "CPU transcription is active; CPU stem separation is still unavailable and fails honestly.",
    keywords: ["models", "limitations", "separation", "ffmpeg", "codec", "cpu"],
    sections: [
      { heading: "Decoding", body: "ffmpeg decodes supported codecs before analysis or transcription jobs run." },
      { heading: "Unavailable separation", body: "CPU stem separation is still unavailable in this slice. Separation jobs fail honestly instead of fabricating stems." }
    ]
  },
  {
    id: "troubleshooting",
    slug: "troubleshooting",
    title: "Troubleshooting",
    category: "Workflow",
    summary: "Check selected clip state, job errors, supported codecs, and whether a control is disabled because no import or note is selected.",
    keywords: ["troubleshoot", "error", "jobs", "disabled", "codec"],
    sections: [
      { heading: "Disabled actions", body: "Analyze, Separate, and Transcribe require a selected import. Note actions require one or more selected notes." },
      { heading: "Job failures", body: "The Jobs panel and status strip show worker errors, including unsupported codecs and unavailable separation." }
    ]
  }
];

function searchableText(entry: WikiEntry): string {
  return [
    entry.title,
    entry.summary,
    entry.category,
    ...entry.keywords,
    ...entry.sections.flatMap((section) => [section.heading, section.body])
  ].join(" ").toLowerCase();
}

export function wikiCategories(entries: WikiEntry[] = wikiEntries): string[] {
  return [...new Set(entries.map((entry) => entry.category))].sort((a, b) => a.localeCompare(b));
}

export function searchWiki(state: WikiSearchState, entries: WikiEntry[] = wikiEntries): WikiSearchResult {
  const query = state.query.trim().toLowerCase();
  const activeCategories = new Set(state.categories);
  const filtered = entries.filter((entry) => {
    const categoryMatches = activeCategories.size === 0 || activeCategories.has(entry.category);
    const queryMatches = query.length === 0 || searchableText(entry).includes(query);
    return categoryMatches && queryMatches;
  });
  const selected = filtered.find((entry) => entry.slug === state.selectedSlug) ?? filtered[0];
  return {
    entries: filtered,
    selected,
    categories: wikiCategories(entries),
    empty: filtered.length === 0
  };
}

export function clearWikiSearch(state: WikiSearchState): WikiSearchState {
  return { query: "", categories: [], selectedSlug: state.selectedSlug };
}

export function findWikiEntry(slug: string, entries: WikiEntry[] = wikiEntries): WikiEntry | undefined {
  return entries.find((entry) => entry.slug === slug);
}
