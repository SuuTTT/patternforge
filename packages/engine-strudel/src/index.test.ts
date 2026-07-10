import { describe, expect, it } from "vitest";
import { createDemoProject } from "@patternforge/score-model";
import { compileProjectToStrudel, createStrudelAdapter, parseStrudelMiniNotation } from "./index";

describe("strudel engine adapter", () => {
  it("compiles layers without leaking engine state into the score model", () => {
    const result = compileProjectToStrudel(createDemoProject());
    expect(result.engine).toBe("strudel");
    expect(result.code).toContain("setcps");
    expect(result.code).toContain("drums:Drums");
    expect(result.code).toContain(".velocity");
  });

  it("parses compiled quantized layers back into partial score events", () => {
    const compiled = compileProjectToStrudel(createDemoProject(), ["bass"]);
    const parsed = parseStrudelMiniNotation(compiled.code);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.score.layers).toHaveLength(1);
    expect(parsed.score.layers[0].id).toBe("bass");
    expect(parsed.score.layers[0].events[0]).toMatchObject({ kind: "note", pitch: "A2", startBeat: 0, durationBeats: 1, velocity: 0.82 });
  });

  it("evaluates and stops through the engine adapter runtime contract", () => {
    const adapter = createStrudelAdapter();
    const compiled = adapter.compile(createDemoProject());
    const running = adapter.evaluate(compiled.code);
    const stopped = adapter.stop();
    expect(adapter.capabilities).toMatchObject({ canCompile: true, canParse: true, canEvaluate: true });
    expect(running.status).toBe("running");
    expect(running.codeHash).toMatch(/[0-9a-f]{8}/);
    expect(stopped.status).toBe("stopped");
  });
});
