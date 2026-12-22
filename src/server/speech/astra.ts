import type { Accent } from "../../shared/types";
import type { FetchLike } from "./azure";

export const DEFAULT_ASTRA_MODEL = "gpt-6.3-astra";

const REQUEST_TIMEOUT_MS = 35_000;
const MAX_OUTPUT_TOKENS = 2_000;

export interface AstraConfig {
  apiKey: string;
  model: string;
}

export interface AstraTranscribeRequest {
  audioWav: Uint8Array;
  accent: Accent;
  config: AstraConfig;
  fetchImpl: FetchLike;
}

type JsonRecord = Record<string, unknown>;

const TRANSCRIBE_INSTRUCTIONS = [
  "You transcribe English text being read aloud by a native French speaker for a pronunciation coach.",
  "Return the exact English passage the speaker is reading, with normal English spelling, capitalization, and punctuation.",
  "When French-accented pronunciation blurs an English sound (such as th said like s, z, t or d; dropped or added initial h; short and long i merged; -ed endings; or French r), infer the intended English word from the sentence context instead of transcribing a phonetic mishearing.",
  "Never invent, paraphrase, or add words the speaker did not read, and preserve the speaker's actual wording.",
  "If there is no intelligible English speech in the recording, return an empty string.",
].join(" ");

const TRANSCRIPT_SCHEMA = {
  type: "object",
  properties: {
    transcript: { type: "string" },
  },
  required: ["transcript"],
  additionalProperties: false,
} as const;

export function toWavDataUrl(audioWav: Uint8Array): string {
  return `data:audio/wav;base64,${Buffer.from(audioWav).toString("base64")}`;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function list(value: unknown, key: string): JsonRecord[] {
  const items = isRecord(value) ? value[key] : undefined;
  return Array.isArray(items) ? items.filter(isRecord) : [];
}

function extractOutputText(payload: unknown): string {
  if (!isRecord(payload) || payload.status !== "completed") return "";
  const parts = list(payload, "output").flatMap((item) => list(item, "content"));
  return parts
    .filter(({ type }) => type === "output_text")
    .map(({ text }) => (typeof text === "string" ? text : ""))
    .join("");
}

function parseTranscript(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const text = isRecord(parsed) && typeof parsed.transcript === "string" ? parsed.transcript : "";
    const cleaned = text.replace(/\s+/g, " ").trim();
    return cleaned || null;
  } catch {
    return null;
  }
}

export async function transcribeWithAstra({
  audioWav,
  accent,
  config,
  fetchImpl,
}: AstraTranscribeRequest): Promise<string | null> {
  try {
    const response = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        max_output_tokens: MAX_OUTPUT_TOKENS,
        reasoning: { effort: "low" },
        store: false,
        instructions: TRANSCRIBE_INSTRUCTIONS,
        text: {
          format: {
            type: "json_schema",
            name: "open_reading_transcript",
            strict: true,
            schema: TRANSCRIPT_SCHEMA,
          },
        },
        input: [
          {
            role: "user",
            content: [
              { type: "input_audio", audio_url: toWavDataUrl(audioWav) },
              {
                type: "input_text",
                text: `Target accent: ${accent}. Transcribe the English text being read aloud.`,
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`Astra transcription: ${config.model} answered HTTP ${response.status}`);
      return null;
    }
    return parseTranscript(extractOutputText(await response.json()));
  } catch {
    return null;
  }
}
