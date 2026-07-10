import { describe, expect, it } from "vitest";
import { DEFAULT_STARTUP_TRACK, defaultStartupArtifact, isTransientUploadStatus, planChunks, progressFor, resolveStartupTrack, retryDelayMs } from "./uploadClient";

describe("studio upload helpers", () => {
  it("plans bounded chunks and progress", () => {
    const chunks = planChunks(1025, 512);
    expect(chunks).toEqual([
      { index: 0, start: 0, end: 512, size: 512 },
      { index: 1, start: 512, end: 1024, size: 512 },
      { index: 2, start: 1024, end: 1025, size: 1 }
    ]);
    expect(progressFor(512, 1024, "chunk")).toMatchObject({ pct: 50, message: "chunk 50%" });
  });

  it("classifies retryable upload failures", () => {
    expect(isTransientUploadStatus(524)).toBe(true);
    expect(isTransientUploadStatus(429)).toBe(true);
    expect(isTransientUploadStatus(400)).toBe(false);
    expect(retryDelayMs(1)).toBe(250);
    expect(retryDelayMs(5)).toBe(3000);
  });


  it("prefers the sidecar default artifact over static playback", async () => {
    const artifact = {
      id: "default-startup-abc",
      filename: DEFAULT_STARTUP_TRACK.filename,
      extension: ".mp3",
      content_type: "audio/mpeg",
      size_bytes: 8335276,
      path: "/runtime/uploads/default.mp3"
    };
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(JSON.stringify(artifact), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const result = await resolveStartupTrack("/ml", fetchImpl);
    expect(result.source).toBe("sidecar");
    expect(result.artifact).toEqual(artifact);
    expect(result.artifact?.source_url).toBeUndefined();
    expect(calls).toEqual(["/ml/defaults/startup-track"]);
  });

  it("falls back to static startup playback when sidecar default is unavailable", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      if (String(input).includes("/defaults/startup-track")) {
        return new Response(JSON.stringify({ detail: { error: "default_asset_not_found" } }), { status: 404 });
      }
      return new Response(null, { status: 200, headers: { "content-length": "8335276" } });
    }) as typeof fetch;
    const result = await resolveStartupTrack("/ml", fetchImpl);
    expect(result.source).toBe("static");
    expect(result.artifact).toMatchObject({
      id: DEFAULT_STARTUP_TRACK.id,
      filename: DEFAULT_STARTUP_TRACK.filename,
      source_url: DEFAULT_STARTUP_TRACK.url,
      size_bytes: 8335276
    });
    expect(calls).toEqual(["/ml/defaults/startup-track", DEFAULT_STARTUP_TRACK.url]);
  });

  it("keeps default track metadata visible while using an ASCII asset URL", () => {
    const artifact = defaultStartupArtifact(8335276);
    expect(DEFAULT_STARTUP_TRACK.url).toBe("/audio/defaults/patternforge-prelude-no-1.mp3");
    expect(artifact.filename).toBe("patternforge-prelude-no-1.mp3");
    expect(artifact.title).toBe("PatternForge Prelude No. 1");
    expect(artifact.profile).toBe("piano");
    expect(artifact.source_url).toBe(DEFAULT_STARTUP_TRACK.url);
  });
});
