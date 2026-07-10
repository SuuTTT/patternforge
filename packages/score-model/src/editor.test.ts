import { describe, expect, it } from "vitest";
import { createDemoProject } from "./index";
import {
  applyVelocityRamp,
  automationValueAt,
  createAutomationLane,
  createLoopRegion,
  cropProjectToLoop,
  deleteSelectedNotes,
  duplicateSelectedNotes,
  quantizeSelectedNotes,
  recordAutomationGesture,
  recordLoopPlaybackTake,
  selectNotesInRange,
  updateSelectedNote,
  velocityLaneForSelection
} from "./editor";

describe("score editor helpers", () => {
  it("resizes and clamps a selected note duration", () => {
    const project = updateSelectedNote(createDemoProject(), { layerId: "bass", eventId: "bass-a" }, { durationBeats: 0.01 });
    const note = project.layers.find((layer) => layer.id === "bass")?.events.find((event) => event.id === "bass-a");
    expect(note).toMatchObject({ kind: "note", durationBeats: 0.125 });
  });

  it("duplicates selected notes with stable copied ids and offset starts", () => {
    const result = duplicateSelectedNotes(
      createDemoProject(),
      [
        { layerId: "bass", eventId: "bass-a" },
        { layerId: "drums", eventId: "kick" }
      ],
      0.5,
      "paste"
    );
    expect(result.selections).toEqual([
      { layerId: "drums", eventId: "kick-paste" },
      { layerId: "bass", eventId: "bass-a-paste" }
    ]);
    const copiedBass = result.project.layers.find((layer) => layer.id === "bass")?.events.find((event) => event.id === "bass-a-paste");
    expect(copiedBass).toMatchObject({ kind: "note", startBeat: 0.5 });
  });

  it("quantizes starts and durations for a multi-note selection", () => {
    const moved = updateSelectedNote(createDemoProject(), { layerId: "bass", eventId: "bass-a" }, { startBeat: 0.37, durationBeats: 0.62 });
    const quantized = quantizeSelectedNotes(moved, [{ layerId: "bass", eventId: "bass-a" }], 0.25);
    const note = quantized.layers.find((layer) => layer.id === "bass")?.events.find((event) => event.id === "bass-a");
    expect(note).toMatchObject({ kind: "note", startBeat: 0.25, durationBeats: 0.5 });
  });

  it("deletes every selected note across layers", () => {
    const project = deleteSelectedNotes(createDemoProject(), [
      { layerId: "bass", eventId: "bass-a" },
      { layerId: "drums", eventId: "hat" }
    ]);
    const ids = project.layers.flatMap((layer) => layer.events.map((event) => event.id));
    expect(ids).not.toContain("bass-a");
    expect(ids).not.toContain("hat");
  });

  it("selects notes inside a beat and pitch marquee", () => {
    const selections = selectNotesInRange(createDemoProject(), { startBeat: 0, endBeat: 1.25, lowPitch: "C2", highPitch: "A2" });
    expect(selections).toEqual([
      { layerId: "drums", eventId: "kick" },
      { layerId: "drums", eventId: "hat" },
      { layerId: "bass", eventId: "bass-a" }
    ]);
  });

  it("creates and applies loop regions without losing overlapping notes", () => {
    const loop = createLoopRegion(3.9, 0.1, 0.25);
    const cropped = cropProjectToLoop(createDemoProject(), loop);
    expect(loop).toMatchObject({ startBeat: 0, endBeat: 4 });
    expect(cropped.sections).toEqual([{ id: "loop-0-4", name: "Loop", startBeat: 0, endBeat: 4 }]);
    expect(cropped.layers.flatMap((layer) => layer.events.map((event) => event.id))).toContain("bass-e");
  });

  it("builds a velocity lane and applies deterministic ramps to selected notes", () => {
    const selection = [
      { layerId: "bass", eventId: "bass-a" },
      { layerId: "bass", eventId: "bass-e" }
    ];
    const lane = velocityLaneForSelection(createDemoProject(), selection);
    const ramped = applyVelocityRamp(createDemoProject(), selection, 0.25, 0.95);
    const notes = ramped.layers.find((layer) => layer.id === "bass")?.events.filter((event) => event.kind === "note");
    expect(lane.map((point) => point.eventId)).toEqual(["bass-a", "bass-e"]);
    expect(notes?.find((event) => event.id === "bass-a")).toMatchObject({ velocity: 0.25 });
    expect(notes?.find((event) => event.id === "bass-e")).toMatchObject({ velocity: 0.95 });
  });

  it("normalizes automation lanes and interpolates values by beat", () => {
    const lane = createAutomationLane(
      "bass",
      "velocity",
      [
        { beat: 4.12, value: 1.4 },
        { beat: 0.12, value: -0.2 }
      ],
      0.25
    );
    expect(lane.points).toEqual([
      { beat: 0, value: 0 },
      { beat: 4, value: 1 }
    ]);
    expect(automationValueAt(lane, 2)).toBe(0.5);
  });

  it("records automation gestures while replacing only the captured range", () => {
    const lane = createAutomationLane("bass", "velocity", [
      { beat: 0, value: 0.2 },
      { beat: 2, value: 0.4 },
      { beat: 4, value: 0.9 }
    ]);
    const recording = recordAutomationGesture(
      lane,
      [
        { beat: 1.12, value: 0.55 },
        { beat: 2.86, value: 0.75 }
      ],
      { resolution: 0.25, replaceStartBeat: 1, replaceEndBeat: 3 }
    );
    expect(recording.replacedPointCount).toBe(1);
    expect(recording.addedPointCount).toBe(2);
    expect(recording.lane.points).toEqual([
      { beat: 0, value: 0.2 },
      { beat: 1, value: 0.55 },
      { beat: 2.75, value: 0.75 },
      { beat: 4, value: 0.9 }
    ]);
  });

  it("records a loop playback take into an editable target layer", () => {
    const loop = createLoopRegion(0, 2);
    const result = recordLoopPlaybackTake(createDemoProject(), loop, "loop-take", {
      takeId: "take-a",
      sourceLayerIds: ["drums", "bass"],
      overdubMode: "replace"
    });
    const target = result.project.layers.find((layer) => layer.id === "loop-take");
    expect(result.take).toMatchObject({
      id: "take-a",
      loopId: "loop-0-2",
      targetLayerId: "loop-take",
      durationBeats: 2,
      overdubMode: "replace"
    });
    expect(result.selections.map((selection) => selection.eventId)).toEqual([
      "take-a-drums-kick",
      "take-a-bass-bass-a",
      "take-a-drums-hat"
    ]);
    expect(target?.events.map((event) => event.id)).toEqual(result.take.eventIds);
  });
});
