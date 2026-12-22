import type { Accent, ReadingScores, WordAssessment } from "../../shared/types";
import { DEFAULT_ASTRA_MODEL, toWavDataUrl } from "../speech/astra";
import type { FetchLike } from "../speech/azure";

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_OUTPUT_TOKENS = 2_000;
const MAX_NOTE_LENGTH = 700;

export const LLM_PROVIDERS = ["anthropic", "gemini", "openai"] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export interface LlmConfig {
  provider: LlmProvider;
  apiKey: string;
  model?: string | undefined;
}

export interface EditorNoteInput {
  paragraph: string;
  accent: Accent;
  scores: ReadingScores;
  words: readonly WordAssessment[];
  audioWav?: Uint8Array | undefined;
}

interface LlmCall {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  readText: (payload: unknown) => string;
}

type JsonRecord = Record<string, unknown>;

const DEFAULT_MODELS: Readonly<Record<LlmProvider, string>> = {
  anthropic: "claude-opus-5-5",
  gemini: "gemini-3.8-flash",
  openai: DEFAULT_ASTRA_MODEL,
};

const SYSTEM_PROMPT = [
  "You write the editor's note in Paragraffe, a pronunciation studio for a native French speaker who reads English paragraphs aloud.",
  "Write two or three sentences of plain prose, in the calm voice of a reference book, addressed to the reader as you.",
  "Comment on rhythm, linking between words, or a French mouth habit that recurs in the measured words, and say what to do with the tongue, the lips or the breath.",
  "Rely only on the measurements given. Do not repeat the scores, congratulate, scold or joke.",
  "Do not use markdown, lists or headings.",
].join(" ");

const AUDIO_SYSTEM_PROMPT = [
  "You write the editor's note in Paragraffe, a pronunciation studio for a native French speaker who reads English paragraphs aloud.",
  "Listen directly to the recording alongside the measured words and scores.",
  "Write two or three sentences of plain prose, in the calm voice of a reference book, addressed to the reader as you.",
  "Comment on rhythm, intonation, linking between words, or a French mouth habit you hear recurring in the recording, and say what to do with the tongue, the lips or the breath.",
  "Stay grounded in what you hear and the measurements given. Do not repeat the scores, congratulate, scold or joke.",
  "Do not use markdown, lists or headings.",
].join(" ");

function describeReading({ paragraph, accent, scores, words }: EditorNoteInput): string {
  const weakestWords = words
    .filter(({ accuracyScore }) => accuracyScore !== null)
    .toSorted((left, right) => (left.accuracyScore ?? 0) - (right.accuracyScore ?? 0))
    .slice(0, 4)
    .map(({ word, ipa, accuracyScore, phonemes }) => ({
      word,
      targetIpa: ipa,
      score: accuracyScore,
      weakestSounds: phonemes
        .toSorted((left, right) => left.score - right.score)
        .slice(0, 2)
        .map(({ symbol, score, heard }) => ({ symbol, score, heard })),
    }));
  return JSON.stringify({ targetAccent: accent, scores, weakestWords, paragraph });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function list(value: unknown, key: string): JsonRecord[] {
  const items = isRecord(value) ? value[key] : undefined;
  return Array.isArray(items) ? items.filter(isRecord) : [];
}

function joinText(parts: readonly JsonRecord[]): string {
  return parts.map(({ text }) => (typeof text === "string" ? text : "")).join("");
}

function anthropicCall(apiKey: string, model: string, prompt: string): LlmCall {
  return {
    url: "https://api.anthropic.com/v1/messages",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: {
      model,
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: { effort: "low" },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: prompt }],
    },
    readText: (payload) =>
      isRecord(payload) && payload.stop_reason === "end_turn"
        ? joinText(list(payload, "content").filter(({ type }) => type === "text"))
        : "",
  };
}

function geminiCall(apiKey: string, model: string, prompt: string): LlmCall {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    headers: { "x-goog-api-key": apiKey },
    body: {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
    },
    readText: (payload) => {
      const candidate = list(payload, "candidates")[0];
      if (candidate?.finishReason !== "STOP") return "";
      return joinText(list(candidate.content, "parts").filter(({ thought }) => thought !== true));
    },
  };
}

function openAiCall(apiKey: string, model: string, prompt: string, audioWav?: Uint8Array): LlmCall {
  const usesAudio = audioWav !== undefined && audioWav.length > 0 && /astra/i.test(model);
  return {
    url: "https://api.openai.com/v1/responses",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: {
      model,
      max_output_tokens: MAX_OUTPUT_TOKENS,
      reasoning: { effort: "low" },
      store: false,
      instructions: usesAudio ? AUDIO_SYSTEM_PROMPT : SYSTEM_PROMPT,
      input: usesAudio
        ? [
            {
              role: "user",
              content: [
                { type: "input_audio", audio_url: toWavDataUrl(audioWav) },
                { type: "input_text", text: prompt },
              ],
            },
          ]
        : prompt,
    },
    readText: (payload) => {
      if (!isRecord(payload) || payload.status !== "completed") return "";
      const parts = list(payload, "output").flatMap((item) => list(item, "content"));
      return joinText(parts.filter(({ type }) => type === "output_text"));
    },
  };
}

type LlmCallBuilder = (
  apiKey: string,
  model: string,
  prompt: string,
  audioWav?: Uint8Array,
) => LlmCall;

const CALLS: Readonly<Record<LlmProvider, LlmCallBuilder>> = {
  anthropic: anthropicCall,
  gemini: geminiCall,
  openai: openAiCall,
};

function cleanNote(text: string): string | null {
  const note = text
    .replace(/[*_#`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return note.length > 0 && note.length <= MAX_NOTE_LENGTH ? note : null;
}

export async function writeEditorNote(
  config: LlmConfig | null,
  input: EditorNoteInput,
  fetchImpl: FetchLike,
): Promise<string | null> {
  if (!config) return null;
  try {
    const { provider, apiKey, model = DEFAULT_MODELS[provider] } = config;
    const call = CALLS[provider](apiKey, model, describeReading(input), input.audioWav);
    const response = await fetchImpl(call.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...call.headers },
      body: JSON.stringify(call.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`Editor's note: ${provider} ${model} answered HTTP ${response.status}`);
      return null;
    }
    return cleanNote(call.readText(await response.json()));
  } catch {
    return null;
  }
}
