import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Accent, ReadingResult } from "../../shared/types";
import { createApp } from "../index";
import { encodeWav, SAMPLE_RATE } from "../speech/wav";

export const AZURE_ENV = { AZURE_SPEECH_KEY: "test-key", AZURE_SPEECH_REGION: "westeurope" };

export interface FakePhoneme {
  name: string;
  score: number;
  heard?: string;
}

export interface FakeWord {
  word: string;
  score?: number;
  error?: "None" | "Omission" | "Insertion" | "Mispronunciation";
  phonemes?: FakePhoneme[];
}

export function speechSamples(...pattern: [seconds: number, isVoiced: boolean][]): Int16Array {
  const parts = pattern.map(([seconds, isVoiced]) =>
    Int16Array.from({ length: Math.round(seconds * SAMPLE_RATE) }, (_, index) =>
      isVoiced ? Math.round(8000 * Math.sin(index / 5)) : 0,
    ),
  );
  const samples = new Int16Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    samples.set(part, offset);
    offset += part.length;
  }
  return samples;
}

export function speechWav(seconds = 2): Uint8Array<ArrayBuffer> {
  return encodeWav(speechSamples([seconds, true]));
}

export function azurePayload(
  words: readonly FakeWord[],
  scores: Record<string, number> = {},
  display?: string,
) {
  return {
    RecognitionStatus: "Success",
    ...(display !== undefined ? { DisplayText: display } : {}),
    Offset: 1_000_000,
    Duration: Math.max(20_000_000, words.length * 3_000_000),
    NBest: [
      {
        ...(display !== undefined ? { Display: display } : {}),
        AccuracyScore: 74,
        FluencyScore: 86,
        CompletenessScore: 100,
        ProsodyScore: 57,
        ...scores,
        Words: words.map(({ word, score = 95, error = "None", phonemes = [] }, index) => ({
          Word: word,
          Offset: 1_000_000 + index * 3_000_000,
          Duration: 2_500_000,
          AccuracyScore: score,
          ErrorType: error,
          Phonemes: phonemes.map((phoneme) => ({
            Phoneme: phoneme.name,
            AccuracyScore: phoneme.score,
            NBestPhonemes: [
              { Phoneme: phoneme.name, Score: phoneme.score },
              ...(phoneme.heard ? [{ Phoneme: phoneme.heard, Score: 100 }] : []),
            ],
          })),
        })),
      },
    ],
  };
}

export function spokenWords(text: string, score = 95): FakeWord[] {
  return (text.match(/[\w']+/g) ?? []).map((word) => ({ word: word.toLowerCase(), score }));
}

export interface ReadingFields {
  mode?: string;
  paragraph?: string | null;
  accent?: string;
  audio?: Uint8Array<ArrayBuffer> | null;
  drillId?: string;
  title?: string;
  durationMs?: string;
}

export function readingRequest({
  paragraph = "Nobody thought the old house would hold.",
  accent = "en-US" satisfies Accent,
  audio = speechWav(),
  ...fields
}: ReadingFields = {}): Request {
  const form = new FormData();
  if (paragraph !== null) form.set("paragraph", paragraph);
  form.set("accent", accent);
  if (audio) form.set("audio", new File([audio], "reading.wav", { type: "audio/wav" }));
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) form.set(name, value);
  }
  return new Request("http://localhost/api/readings", { method: "POST", body: form });
}

type AppOptions = NonNullable<Parameters<typeof createApp>[0]>;

export async function createTestApp(options: Omit<AppOptions, "dataDir"> = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), "paragraffe-data-"));
  const app = createApp({
    env: {},
    fetchImpl: () => Promise.reject(new Error("Appel réseau inattendu")),
    ...options,
    dataDir,
  });
  return {
    dataDir,
    fetch: app.fetch,
    get: (path: string, init?: RequestInit) =>
      app.fetch(new Request(`http://localhost${path}`, init)),
    async read(fields?: ReadingFields): Promise<ReadingResult> {
      const response = await app.fetch(readingRequest(fields));
      if (!response.ok) throw new Error(await response.text());
      return (await response.json()) as ReadingResult;
    },
    async dispose() {
      app.close();
      await rm(dataDir, { recursive: true, force: true });
    },
  };
}
