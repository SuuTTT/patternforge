import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  addGeneratedEvents,
  applyVariant,
  applyParameterTransform,
  applyRefinement,
  createGenerationBrief,
  generateVariants,
  repairGeneratedVariant,
  rateVariant,
  reviewQueue,
  validateGeneratedEvents,
  variantExperimentReport,
  undoNode
} from "./generation";

describe("controlled generation workflow", () => {
  it("creates constrained generation briefs", () => {
    const brief = createGenerationBrief("bass", "bright answer", [2, 4]);
    expect(brief.constraints.keepMelodyFixed).toBe(true);
    expect(brief.constraints.maxChordExtension).toBe("9th");
  });

  it("adds generated events as unreviewed material", () => {
    const project = addGeneratedEvents(createDemoProject(), createGenerationBrief("bass", "answer", [2, 4]));
    expect(reviewQueue(project)).toHaveLength(2);
  });

  it("refinement operators mark edited provenance", () => {
    const generated = addGeneratedEvents(createDemoProject(), createGenerationBrief("bass", "answer", [2, 4]));
    const refined = applyRefinement(generated, "bass", "halve_velocity");
    expect(refined.layers.find((layer) => layer.id === "bass")?.events.some((event) => event.provenance === "ai-edited")).toBe(true);
  });

  it("creates undo metadata for branchable history", () => {
    const node = undoNode(createDemoProject(), "before generation");
    expect(node.eventCount).toBeGreaterThan(0);
  });

  it("generates constrained variants from both generation paths", () => {
    const variants = generateVariants(createGenerationBrief("bass", "bright answer", [2, 4]), 3);
    expect(variants).toHaveLength(3);
    expect(new Set(variants.map((variant) => variant.path))).toEqual(new Set(["llm-pattern", "symbolic-model"]));
    expect(variants.every((variant) => variant.constraintsSatisfied)).toBe(true);
    expect(variants.every((variant) => variant.validation.ok)).toBe(true);
  });

  it("applies and rates generated variants for experiment logging", () => {
    const variant = generateVariants(createGenerationBrief("bass", "answer", [2, 4]), 1)[0];
    const project = applyVariant(createDemoProject(), variant);
    const rating = rateVariant(variant, 5, "usable");
    expect(reviewQueue(project)).toHaveLength(2);
    expect(variantExperimentReport([rating])).toMatchObject({
      ratingCount: 1,
      bestVariantId: variant.id,
      loggedForResearch: true
    });
  });

  it("rejects invalid generated material before applying it", () => {
    const brief = { ...createGenerationBrief("bass", "answer", [2, 4]), instrument: "bass" as const };
    const invalid = {
      id: "bad-variant",
      path: "llm-pattern" as const,
      targetLayerId: "bass",
      label: "bad",
      events: [
        {
          kind: "note" as const,
          id: "too-high",
          pitch: "C8",
          startBeat: 99,
          durationBeats: 8,
          velocity: 0.7,
          provenance: "ai-unreviewed" as const
        }
      ],
      constraintsSatisfied: false,
      validation: validateGeneratedEvents([], brief)
    };
    const validation = validateGeneratedEvents(invalid.events, brief);
    expect(validation.violations.map((violation) => violation.code)).toEqual(["outside-scope", "outside-range"]);
    expect(() => applyVariant(createDemoProject(), { ...invalid, validation })).toThrow("Cannot apply invalid variant");
  });

  it("repairs generated variants into scoped instrument-safe material", () => {
    const brief = { ...createGenerationBrief("bass", "answer", [2, 4]), instrument: "bass" as const };
    const invalid = {
      id: "repairable-variant",
      path: "symbolic-model" as const,
      targetLayerId: "bass",
      label: "repairable",
      events: [
        {
          kind: "note" as const,
          id: "too-high",
          pitch: "C8",
          startBeat: 99,
          durationBeats: 8,
          velocity: 0.7,
          provenance: "ai-unreviewed" as const
        }
      ],
      constraintsSatisfied: false,
      validation: validateGeneratedEvents([], brief)
    };
    const repaired = repairGeneratedVariant(invalid, brief);
    const repairedNote = repaired.variant.events[0];
    expect(repaired.repaired).toBe(true);
    expect(repaired.repairLog).toEqual(["outside-scope", "outside-range"]);
    expect(repaired.variant.validation.ok).toBe(true);
    expect(repairedNote.kind === "note" && repairedNote.pitch).toBe("G4");
    expect(applyVariant(createDemoProject(), repaired.variant).layers.find((layer) => layer.id === "bass")?.events.length).toBeGreaterThan(2);
  });

  it("applies deterministic parameter re-touch transforms", () => {
    const generated = addGeneratedEvents(createDemoProject(), createGenerationBrief("bass", "answer", [2, 4]));
    const swung = applyParameterTransform(generated, "bass", { kind: "swing", amountPct: 60 });
    const humanized = applyParameterTransform(generated, "bass", {
      kind: "humanize",
      timingBeats: 0.02,
      velocityPct: 10,
      seed: 7
    });
    const quantized = applyParameterTransform(humanized, "bass", { kind: "quantize", gridBeats: 1, strengthPct: 100 });
    const octaved = applyParameterTransform(generated, "bass", { kind: "octave", shift: 1 });
    const thinned = applyParameterTransform(generated, "bass", { kind: "density", keepEvery: 2 });
    const swungBass = swung.layers.find((layer) => layer.id === "bass")?.events ?? [];
    const humanBass = humanized.layers.find((layer) => layer.id === "bass")?.events ?? [];
    const quantBass = quantized.layers.find((layer) => layer.id === "bass")?.events ?? [];
    const octaveBass = octaved.layers.find((layer) => layer.id === "bass")?.events ?? [];
    const thinBass = thinned.layers.find((layer) => layer.id === "bass")?.events ?? [];
    expect(swungBass.some((event) => event.provenance === "ai-edited")).toBe(true);
    expect(humanBass).toEqual(
      applyParameterTransform(generated, "bass", {
        kind: "humanize",
        timingBeats: 0.02,
        velocityPct: 10,
        seed: 7
      }).layers.find((layer) => layer.id === "bass")?.events
    );
    expect(quantBass.every((event) => event.kind !== "note" || Number.isInteger(event.startBeat))).toBe(true);
    expect(octaveBass.some((event) => event.kind === "note" && event.pitch === "A3")).toBe(true);
    expect(thinBass.length).toBeLessThan(generated.layers.find((layer) => layer.id === "bass")?.events.length ?? 0);
  });
});
