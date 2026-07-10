export type UploadedArtifact = {
  id: string;
  filename: string;
  extension: string;
  content_type: string;
  size_bytes: number;
  path: string;
  source_url?: string;
  title?: string;
  profile?: string;
  provenance?: string;
  duration_seconds?: number;
  sha256?: string;
};

export type UploadProgress = {
  phase: "legacy" | "init" | "chunk" | "complete";
  loadedBytes: number;
  totalBytes: number;
  pct: number;
  message: string;
};

type ChunkSession = {
  id: string;
  filename: string;
  chunk_size: number;
  total_size: number;
  total_chunks: number;
  received_chunks: number[];
};

type FetchLike = typeof fetch;

export const CHUNK_SIZE_BYTES = 512 * 1024;
export const CHUNKED_UPLOAD_THRESHOLD_BYTES = 1024 * 1024;
export const MAX_CHUNK_ATTEMPTS = 4;

export const DEFAULT_STARTUP_TRACK = {
  id: "patternforge-prelude-no-1",
  url: "/audio/defaults/patternforge-prelude-no-1.mp3",
  filename: "patternforge-prelude-no-1.mp3",
  title: "PatternForge Prelude No. 1",
  profile: "piano",
  provenance: "Original project-authored deterministic piano demo.",
  contentType: "audio/mpeg",
  extension: ".mp3"
} as const;

export function defaultStartupArtifact(sizeBytes = 0): UploadedArtifact {
  return {
    id: DEFAULT_STARTUP_TRACK.id,
    filename: DEFAULT_STARTUP_TRACK.filename,
    extension: DEFAULT_STARTUP_TRACK.extension,
    content_type: DEFAULT_STARTUP_TRACK.contentType,
    size_bytes: sizeBytes,
    path: DEFAULT_STARTUP_TRACK.url,
    source_url: DEFAULT_STARTUP_TRACK.url,
    title: DEFAULT_STARTUP_TRACK.title,
    profile: DEFAULT_STARTUP_TRACK.profile,
    provenance: DEFAULT_STARTUP_TRACK.provenance
  };
}


export type StartupTrackResolution = {
  artifact?: UploadedArtifact;
  source: "sidecar" | "static" | "unavailable";
  message: string;
};

export async function resolveStartupTrack(baseUrl: string, fetchImpl: FetchLike = fetch): Promise<StartupTrackResolution> {
  try {
    const response = await fetchImpl(`${baseUrl}/defaults/startup-track`);
    if (response.ok) {
      return { artifact: await response.json() as UploadedArtifact, source: "sidecar", message: "sidecar default artifact" };
    }
  } catch {
    // Fall through to static playback.
  }
  try {
    const response = await fetchImpl(DEFAULT_STARTUP_TRACK.url, { method: "HEAD" });
    if (!response.ok) return { source: "unavailable", message: DEFAULT_STARTUP_TRACK.url };
    const size = Number(response.headers.get("content-length") ?? 0);
    return {
      artifact: defaultStartupArtifact(Number.isFinite(size) ? size : 0),
      source: "static",
      message: DEFAULT_STARTUP_TRACK.url
    };
  } catch {
    return { source: "unavailable", message: DEFAULT_STARTUP_TRACK.url };
  }
}

export function planChunks(totalBytes: number, chunkSize = CHUNK_SIZE_BYTES) {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
  const chunks: Array<{ index: number; start: number; end: number; size: number }> = [];
  for (let start = 0, index = 0; start < totalBytes; start += chunkSize, index += 1) {
    const end = Math.min(totalBytes, start + chunkSize);
    chunks.push({ index, start, end, size: end - start });
  }
  return chunks;
}

export function progressFor(completedBytes: number, totalBytes: number, phase: UploadProgress["phase"]): UploadProgress {
  const pct = totalBytes > 0 ? Math.min(100, Math.round((completedBytes / totalBytes) * 100)) : 0;
  return { phase, loadedBytes: completedBytes, totalBytes, pct, message: `${phase} ${pct}%` };
}

export function isTransientUploadStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

export function retryDelayMs(attempt: number): number {
  return Math.min(3000, 250 * 2 ** Math.max(0, attempt - 1));
}

export async function uploadAudioFile(file: File, options: {
  baseUrl: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
}): Promise<UploadedArtifact> {
  if (file.size < CHUNKED_UPLOAD_THRESHOLD_BYTES) {
    return uploadLegacy(file, options);
  }
  return uploadChunked(file, options);
}

async function uploadLegacy(file: File, options: { baseUrl: string; fetchImpl?: FetchLike; signal?: AbortSignal; onProgress?: (progress: UploadProgress) => void }): Promise<UploadedArtifact> {
  const fetcher = options.fetchImpl ?? fetch;
  const form = new FormData();
  form.append("file", file);
  options.onProgress?.(progressFor(0, file.size, "legacy"));
  const response = await fetcher(`${options.baseUrl}/uploads`, { method: "POST", body: form, signal: options.signal });
  if (!response.ok) throw new Error(await responseError(response));
  options.onProgress?.(progressFor(file.size, file.size, "legacy"));
  return await response.json() as UploadedArtifact;
}

async function uploadChunked(file: File, options: { baseUrl: string; fetchImpl?: FetchLike; signal?: AbortSignal; onProgress?: (progress: UploadProgress) => void }): Promise<UploadedArtifact> {
  const fetcher = options.fetchImpl ?? fetch;
  const chunks = planChunks(file.size, CHUNK_SIZE_BYTES);
  const sha256 = await sha256Blob(file).catch(() => undefined);
  options.onProgress?.(progressFor(0, file.size, "init"));
  const init = await fetcher(`${options.baseUrl}/uploads/chunked/init`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ filename: file.name, content_type: file.type || "application/octet-stream", total_size: file.size, chunk_size: CHUNK_SIZE_BYTES, sha256 }),
    signal: options.signal
  });
  if (!init.ok) throw new Error(await responseError(init));
  const session = await init.json() as ChunkSession;
  const status = await fetcher(`${options.baseUrl}/uploads/chunked/${session.id}/status`, { signal: options.signal });
  const received = new Set<number>(status.ok ? ((await status.json()) as ChunkSession).received_chunks : session.received_chunks);
  let uploadedBytes = chunks.filter((chunk) => received.has(chunk.index)).reduce((total, chunk) => total + chunk.size, 0);
  options.onProgress?.(progressFor(uploadedBytes, file.size, "chunk"));
  try {
    for (const chunk of chunks) {
      if (received.has(chunk.index)) continue;
      const body = file.slice(chunk.start, chunk.end);
      await putChunkWithRetry(fetcher, `${options.baseUrl}/uploads/chunked/${session.id}/chunks/${chunk.index}`, body, options.signal);
      uploadedBytes += chunk.size;
      options.onProgress?.(progressFor(uploadedBytes, file.size, "chunk"));
    }
    options.onProgress?.(progressFor(file.size, file.size, "complete"));
    const complete = await fetcher(`${options.baseUrl}/uploads/chunked/${session.id}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sha256 ? { sha256 } : {}),
      signal: options.signal
    });
    if (!complete.ok) throw new Error(await responseError(complete));
    return await complete.json() as UploadedArtifact;
  } catch (error) {
    if (options.signal?.aborted) {
      await fetcher(`${options.baseUrl}/uploads/chunked/${session.id}`, { method: "DELETE" }).catch(() => undefined);
    }
    throw error;
  }
}

async function putChunkWithRetry(fetcher: FetchLike, url: string, body: Blob, signal?: AbortSignal): Promise<void> {
  for (let attempt = 1; attempt <= MAX_CHUNK_ATTEMPTS; attempt += 1) {
    const response = await fetcher(url, { method: "PUT", body, signal });
    if (response.ok) return;
    if (!isTransientUploadStatus(response.status) || attempt === MAX_CHUNK_ATTEMPTS) {
      throw new Error(await responseError(response));
    }
    await sleep(retryDelayMs(attempt));
  }
}

async function responseError(response: Response): Promise<string> {
  try {
    const payload = await response.json() as { detail?: unknown };
    const detail = payload.detail;
    if (typeof detail === "string") return detail;
    if (detail && typeof detail === "object" && "error" in detail) return String((detail as { error: unknown }).error);
    return JSON.stringify(payload);
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function sha256Blob(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("sha256_unavailable");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}
