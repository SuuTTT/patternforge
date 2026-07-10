import { describe, expect, it } from "vitest";
import {
  applyArrangementTrick,
  arrangementTrickLesson,
  listArrangementTricks,
  reviewQueue
} from "./index";
import { createDemoProject, summarizeProvenance } from "./index";

describe("arrangement tricks", () => {
  it("lists reusable arrangement ideas", () => {
    const tricks = listArrangementTricks();
    expect(tricks).toHaveLength(20);
    expect(tricks.map((trick) => trick.id)).toContain("backdoor-turnaround");
    expect(new Set(tricks.map((trick) => trick.recipe)).size).toBeGreaterThanOrEqual(8);
  });

  it("adds arrangement material as unreviewed events only", () => {
    const project = applyArrangementTrick(createDemoProject(), "call-response-bass");
    expect(reviewQueue(project)).toHaveLength(2);
    expect(summarizeProvenance(project)["ai-unreviewed"]).toBe(2);
  });

  it("can explain a trick for the education surface", () => {
    const lesson = arrangementTrickLesson("ghost-hat-lift");
    expect(lesson.reviewRule).toMatch(/ai-unreviewed/);
  });

  it("applies harmony, texture, and form recipes as reviewable material", () => {
    const harmony = applyArrangementTrick(createDemoProject(), "drop-two-voicing");
    const texture = applyArrangementTrick(createDemoProject(), "register-separation");
    const form = applyArrangementTrick(createDemoProject(), "section-boundary-fill");
    expect(reviewQueue(harmony).map((item) => item.label)).toEqual(["Am9", "D9"]);
    expect(reviewQueue(texture).map((item) => item.label)).toEqual(["A2", "E4"]);
    expect(reviewQueue(form)).toHaveLength(2);
  });
});
