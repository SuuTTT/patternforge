import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  checkCurriculumExercise,
  createPracticeExercise,
  createTheoryLesson,
  critiqueComposition,
  listCurriculumLessons
} from "./education";

describe("education and critique layer", () => {
  it("creates lessons grounded in project harmony", () => {
    const lesson = createTheoryLesson(createDemoProject(), "intermediate", [0, 4]);
    expect(lesson.claims.length).toBeGreaterThan(0);
    expect(lesson.playableVariants[0].targetLayerId).toBe("chords");
  });

  it("creates structured composition critique with reviewable edits", () => {
    const critique = critiqueComposition(createDemoProject());
    expect(critique.suggestedEdits.every((edit) => edit.accepted === false)).toBe(true);
    expect(critique.arrangement[0]).toContain("layers");
    expect(critique.findings.every((finding) => finding.barRange[0] >= 1)).toBe(true);
    expect(critique.findings.map((finding) => finding.severity)).toContain("suggestion");
    expect(critique.suggestedEdits[0].suggestedEdit.events[0]).toMatchObject({ kind: "note" });
  });

  it("filters critique dimensions while preserving linked findings", () => {
    const critique = critiqueComposition(createDemoProject(), ["rhythm"]);
    expect(critique.dimensions).toEqual(["rhythm"]);
    expect(critique.findings).toHaveLength(1);
    expect(critique.findings[0]).toMatchObject({
      id: "rhythm-syncopation",
      dimension: "rhythm",
      barRange: [1, 4],
      severity: "suggestion"
    });
    expect(critique.harmony).toEqual([]);
    expect(critique.suggestedEdits[0]).toMatchObject({ label: "Add sparse counterline", targetLayerId: "bass" });
  });

  it("creates instrument-specific practice exercises", () => {
    const exercise = createPracticeExercise(createDemoProject(), "trumpet-bb", "bass");
    expect(exercise.tempoPct).toBe(70);
    expect(exercise.instructions.join(" ")).toContain("B-flat trumpet");
  });

  it("lists sequenced curriculum lessons with checkable predicates", () => {
    const lessons = listCurriculumLessons();
    expect(lessons.map((lesson) => lesson.sequence)).toEqual([1, 2, 3]);
    expect(lessons[0].exercise.predicates).toContain("has_stepwise_motion");
  });

  it("checks curriculum exercises against the score model", () => {
    const project = createDemoProject();
    const motion = checkCurriculumExercise(project, "intervals-motion");
    const seventh = checkCurriculumExercise(project, "seventh-color");
    expect(motion.passed).toBe(false);
    expect(motion.results[0].feedback).toContain("whole step");
    expect(seventh.results.find((result) => result.predicate === "uses_seventh_chord")?.passed).toBe(true);
    expect(seventh.passed).toBe(false);
  });
});
