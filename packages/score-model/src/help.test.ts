import { describe, expect, it } from "vitest";
import {
  clearWikiSearch,
  nextTutorialStep,
  previousTutorialStep,
  restartTutorial,
  searchWiki,
  tutorialSteps,
  tutorialView,
  tutorialWikiSlug,
  wikiEntries
} from "./index";

describe("help wiki", () => {
  it("searches title, summary, category, keywords, and section text", () => {
    expect(searchWiki({ query: "Basic Pitch", categories: [] }).entries.map((entry) => entry.slug)).toContain("basic-pitch-transcription");
    expect(searchWiki({ query: "amplitude proxy", categories: [] }).entries.map((entry) => entry.slug)).toContain("confidence-correction");
    expect(searchWiki({ query: "Workflow", categories: [] }).entries.length).toBeGreaterThan(1);
  });

  it("filters categories and keeps selection deterministic", () => {
    const result = searchWiki({ query: "", categories: ["Models"], selectedSlug: "piano-roll" });
    expect(result.entries.every((entry) => entry.category === "Models")).toBe(true);
    expect(result.selected?.slug).toBe(result.entries[0].slug);
  });

  it("reports empty results and resets search without losing selection", () => {
    const empty = searchWiki({ query: "no-such-term", categories: ["Audio"], selectedSlug: "audio-playback" });
    expect(empty.empty).toBe(true);
    expect(empty.selected).toBeUndefined();
    const reset = clearWikiSearch({ query: "no-such-term", categories: ["Audio"], selectedSlug: "audio-playback" });
    expect(reset).toEqual({ query: "", categories: [], selectedSlug: "audio-playback" });
    expect(searchWiki(reset).selected?.slug).toBe("audio-playback");
  });

  it("contains the required help article set", () => {
    expect(wikiEntries.map((entry) => entry.title)).toEqual(expect.arrayContaining([
      "Quick Start",
      "Audio Import & Privacy",
      "Audio Playback",
      "Analysis",
      "Basic Pitch Transcription",
      "Confidence & Correction",
      "Piano Roll",
      "AI Proposal Review",
      "Notation",
      "Code/Export",
      "Keyboard Shortcuts",
      "Models & Limitations",
      "Troubleshooting"
    ]));
  });
});

describe("help tutorial", () => {
  it("clamps navigation bounds and marks completion on finish", () => {
    expect(previousTutorialStep({ index: 0, completed: false }).index).toBe(0);
    let state = { index: tutorialSteps.length - 1, completed: false };
    state = nextTutorialStep(state);
    expect(state.index).toBe(tutorialSteps.length - 1);
    expect(state.completed).toBe(true);
    expect(tutorialView({ index: 99, completed: true }).progressLabel).toBe(`${tutorialSteps.length} / ${tutorialSteps.length}`);
  });

  it("restarts tutorial progress", () => {
    expect(restartTutorial()).toEqual({ index: 0, completed: false });
    expect(tutorialView(restartTutorial()).canPrevious).toBe(false);
  });

  it("maps tutorial steps to contextual wiki articles", () => {
    expect(tutorialWikiSlug("transcribe-clip")).toBe("basic-pitch-transcription");
    expect(tutorialWikiSlug("review-proposals")).toBe("ai-proposal-review");
    expect(tutorialSteps.every((step) => Boolean(searchWiki({ query: "", categories: [], selectedSlug: step.wikiSlug }).selected))).toBe(true);
  });
});
