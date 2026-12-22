import { AUDIO_TOO_LARGE_MESSAGE, MAX_AUDIO_BYTES } from "../shared/scoring";
import type {
  Accent,
  ApiErrorResponse,
  ConfigResponse,
  Drill,
  LedgerResponse,
  ReadingMode,
  ReadingResult,
} from "../shared/types";

const SCORING_TIMEOUT_MS = 180_000;

export interface ReadingSubmission {
  mode?: ReadingMode;
  audio: Blob;
  paragraph: string;
  accent: Accent;
  drillId: string | null;
  title: string;
  durationMs: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body: Partial<ApiErrorResponse> = await response.json().catch(() => ({}));
  return new ApiError(
    response.status,
    body.message ?? "The server could not answer this request.",
    body.retryable ?? response.status >= 500,
  );
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "The Paragraffe server didn't answer.", true);
  }
  if (!response.ok) throw await toApiError(response);
  return response;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init);
  return response.json();
}

export function getConfig(): Promise<ConfigResponse> {
  return requestJson("/api/config");
}

export async function getDrills(): Promise<Drill[]> {
  const { drills } = await requestJson<{ drills: Drill[] }>("/api/drills");
  return drills;
}

export function getLedger(): Promise<LedgerResponse> {
  return requestJson("/api/ledger");
}

export function getReading(id: string): Promise<ReadingResult> {
  return requestJson(`/api/readings/${encodeURIComponent(id)}`);
}

export async function getAudio(url: string): Promise<Blob> {
  const response = await request(url);
  return response.blob();
}

export async function submitReading(submission: ReadingSubmission): Promise<ReadingResult> {
  if (submission.audio.size > MAX_AUDIO_BYTES) {
    throw new ApiError(413, AUDIO_TOO_LARGE_MESSAGE, false);
  }
  const mode = submission.mode ?? "scripted";
  const form = new FormData();
  form.set("mode", mode);
  form.set("audio", new File([submission.audio], "reading.wav", { type: "audio/wav" }));
  if (mode === "scripted") {
    form.set("paragraph", submission.paragraph);
    form.set("title", submission.title);
    if (submission.drillId) form.set("drillId", submission.drillId);
  }
  form.set("accent", submission.accent);
  form.set("durationMs", String(submission.durationMs));
  return requestJson("/api/readings", {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(SCORING_TIMEOUT_MS),
  });
}
