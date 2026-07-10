import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import { exportBundle, importProjectJson, importSimplePattern } from "./exchange";

describe("score exchange helpers", () => {
  it("exports canonical score artifacts", () => {
    const bundle = exportBundle(createDemoProject());
    expect(bundle.projectJson).toContain("Midnight Sketch");
    expect(bundle.midiLikeCsv).toContain("layer,event_type");
    expect(bundle.musicXmlSketch).toContain("score-partwise");
  });

  it("imports project JSON without losing layers", () => {
    const bundle = exportBundle(createDemoProject());
    expect(importProjectJson(bundle.projectJson).layers.length).toBeGreaterThan(1);
  });

  it("imports a simple pattern as unreviewed AI material", () => {
    const layer = importSimplePattern("sketch", "Am7 D9 Gmaj7");
    expect(layer.events).toHaveLength(3);
    expect(layer.events[0].provenance).toBe("ai-unreviewed");
  });
});
