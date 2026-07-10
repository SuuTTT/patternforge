import { describe, expect, it } from "vitest";
import {
  acceptProposal,
  createDemoProject,
  createProposal,
  parseProject,
  serializeProject,
  summarizeProvenance
} from "./index";

describe("score model", () => {
  it("round-trips through JSON", () => {
    const project = createDemoProject();
    expect(parseProject(serializeProject(project)).title).toBe(project.title);
  });

  it("does not apply proposals until explicit accept", () => {
    const project = createDemoProject();
    const proposal = createProposal(project, "Add bass answer", "bass", "n(0 7 5)");
    expect(summarizeProvenance(project)["ai-accepted"]).toBe(0);
    const accepted = acceptProposal(project, proposal);
    expect(summarizeProvenance(accepted)["ai-accepted"]).toBe(1);
  });
});
