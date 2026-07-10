import { describe, expect, it } from "vitest";
import { createDemoProject, generateVariants, createGenerationBrief, summarizeProvenance } from "./index";
import { isEventLocked, lockSummary, partialAccept } from "./locks";

describe("lock hierarchy and partial acceptance", () => {
  it("detects note, bar, layer, and section locks", () => {
    const project = createDemoProject();
    const event = { id: "candidate", startBeat: 8, durationBeats: 1 };
    expect(isEventLocked(project, "bass", event, [{ kind: "note", layerId: "bass", eventId: "candidate" }])).toBe(true);
    expect(isEventLocked(project, "bass", event, [{ kind: "bar", layerId: "bass", bar: 2 }])).toBe(true);
    expect(isEventLocked(project, "bass", event, [{ kind: "layer", layerId: "bass" }])).toBe(true);
    expect(isEventLocked(project, "bass", event, [{ kind: "section", sectionId: "intro" }])).toBe(true);
    expect(lockSummary([{ kind: "bar", layerId: "bass", bar: 2 }]).bars).toBe(1);
  });

  it("partially accepts only selected unlocked AI events", () => {
    const project = createDemoProject();
    const variant = generateVariants(createGenerationBrief("bass", "bright answer", [2, 4]), 1)[0];
    const result = partialAccept(project, {
      layerId: "bass",
      proposedEvents: variant.events,
      eventIds: [variant.events[0].id],
      locks: []
    });
    expect(result.acceptedEventIds).toEqual([variant.events[0].id]);
    expect(result.rejectedEventIds).toEqual([variant.events[1].id]);
    expect(summarizeProvenance(result.project)["ai-accepted"]).toBe(1);
  });

  it("refuses locked events during partial acceptance", () => {
    const project = createDemoProject();
    const variant = generateVariants(createGenerationBrief("bass", "bright answer", [2, 4]), 1)[0];
    const result = partialAccept(project, {
      layerId: "bass",
      proposedEvents: variant.events,
      locks: [{ kind: "bar", layerId: "bass", bar: 2 }]
    });
    expect(result.acceptedEventIds).toEqual([]);
    expect(result.lockedEventIds).toEqual(variant.events.map((event) => event.id));
  });
});
