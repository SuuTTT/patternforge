import { describe, expect, it } from "vitest";
import { applySnippet, createDemoProject, extractProgressionAsSnippet, libraryIndex, searchSnippets, summarizeProvenance } from "./index";

describe("project and snippet library", () => {
  it("searches curated snippets by tag", () => {
    expect(searchSnippets("jazz").map((snippet) => snippet.id)).toContain("ii-v-i-minor");
  });

  it("applies snippets as unreviewed material", () => {
    const project = applySnippet(createDemoProject(), "ii-v-i-minor");
    expect(summarizeProvenance(project)["ai-unreviewed"]).toBe(3);
  });

  it("indexes projects and snippets for local-first library search", () => {
    const index = libraryIndex([createDemoProject()]);
    expect(index.some((entry) => entry.kind === "project")).toBe(true);
    expect(index.some((entry) => entry.kind === "snippet")).toBe(true);
  });

  it("extracts chord tracks as reusable progression snippets", () => {
    const snippet = extractProgressionAsSnippet(createDemoProject(), "demo-progression", "Demo progression", 0, 8);
    expect(snippet).toMatchObject({ id: "demo-progression", kind: "progression", targetLayerId: "chords" });
    expect(snippet.events.map((event) => event.kind)).toEqual(["chord", "chord"]);
    expect(snippet.events[0]).toMatchObject({ id: "demo-progression-am", startBeat: 0, provenance: "ai-unreviewed" });
  });
});
