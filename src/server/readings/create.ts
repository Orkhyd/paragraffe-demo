import {
  AUDIO_TOO_LARGE_MESSAGE,
  countWords,
  isAccent,
  MAX_AUDIO_BYTES,
  MAX_PARAGRAPH_WORDS,
} from "../../shared/scoring";
import type { Accent, EngineMode, ReadingMode, ReadingResult } from "../../shared/types";
import { writeEditorNote } from "../coaching/llm";
import { coachWords } from "../coaching/rulebook";
import type { ServerConfig } from "../config";
import type { ReadingStore } from "../db/database";
import { findDrill } from "../drills/catalog";
import { errorResponse } from "../http";
import { extractSamples } from "../ledger/sounds";
import type { SpeechAssessment } from "../speech/assessment";
import { transcribeWithAstra } from "../speech/astra";
import { AzureUnavailableError, assessWithAzure, type FetchLike } from "../speech/azure";
import { assessDemo, assessOpenDemo } from "../speech/demo";
import { decodeWav, encodeWav, samplesToMs } from "../speech/wav";

const MAX_FORM_OVERHEAD_BYTES = 64 * 1024;
const MAX_TITLE_LENGTH = 120;
const ESTIMATED_MS_PER_WORD = 420;

export interface ReadingContext {
  config: ServerConfig;
  fetchImpl: FetchLike;
  now: () => Date;
  store: () => ReadingStore;
}

export interface ReadingForm {
  mode: ReadingMode;
  audio: File;
  paragraph: string;
  wordCount: number;
  accent: Accent;
  drillId: string | null;
  title: string;
  durationMs: number | null;
}

function invalid(error: string, message: string, status = 400): Response {
  return errorResponse(status, { error, message });
}

function audioTooLarge(): Response {
  return invalid("audio_too_large", AUDIO_TOO_LARGE_MESSAGE, 413);
}

function readText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function deriveTitle(paragraph: string): string {
  const words = paragraph.split(/\s+/);
  const opening = words
    .slice(0, 6)
    .join(" ")
    .replace(/[^\p{L}\p{N}]+$/u, "");
  return words.length > 6 ? `${opening}…` : opening;
}

export async function readForm(request: Request): Promise<ReadingForm | Response> {
  if (Number(request.headers.get("Content-Length")) > MAX_AUDIO_BYTES + MAX_FORM_OVERHEAD_BYTES) {
    return audioTooLarge();
  }
  const form = await request.formData().catch(() => null);
  if (!form) return invalid("form_invalid", "Send the reading as multipart form data.");

  const rawMode = readText(form, "mode") || "scripted";
  if (rawMode !== "scripted" && rawMode !== "open") {
    return invalid("mode_invalid", "Choose scripted or open mode.");
  }
  const mode: ReadingMode = rawMode;

  const paragraph = mode === "open" ? "" : readText(form, "paragraph").replaceAll("\r\n", "\n");
  const wordCount = countWords(paragraph);
  if (mode === "scripted" && wordCount === 0) {
    return invalid("paragraph_empty", "Write or paste a paragraph first.");
  }
  if (mode === "scripted" && wordCount > MAX_PARAGRAPH_WORDS) {
    return invalid(
      "paragraph_too_long",
      `The paragraph has ${wordCount} words. The limit is ${MAX_PARAGRAPH_WORDS}.`,
    );
  }
  const accent = readText(form, "accent");
  if (!isAccent(accent)) return invalid("accent_invalid", "Choose en-US or en-GB.");

  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) {
    return invalid("audio_missing", "No recording was received.");
  }
  if (audio.size > MAX_AUDIO_BYTES) return audioTooLarge();

  const drill = mode === "scripted" ? findDrill(readText(form, "drillId")) : undefined;
  const title = readText(form, "title").slice(0, MAX_TITLE_LENGTH);
  const durationMs = Math.round(Number(readText(form, "durationMs")));
  return {
    mode,
    audio,
    paragraph,
    wordCount,
    accent,
    drillId: drill?.id ?? null,
    title: title || drill?.title || (paragraph ? deriveTitle(paragraph) : ""),
    durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : null,
  };
}

function composeResult(
  form: ReadingForm,
  assessment: SpeechAssessment,
  engine: EngineMode,
  durationMs: number,
  now: Date,
): ReadingResult {
  const paragraph = assessment.paragraph ?? form.paragraph;
  const title = form.title || (paragraph ? deriveTitle(paragraph) : "Open reading");
  return {
    id: crypto.randomUUID(),
    createdAt: now.toISOString(),
    mode: form.mode,
    drillId: form.drillId,
    title,
    paragraph,
    accent: form.accent,
    engine,
    isDemo: engine === "demo",
    durationMs,
    scores: assessment.scores,
    words: coachWords(assessment.words),
    editorNote: null,
    audioUrl: null,
    tooLittleSpeech: assessment.tooLittleSpeech,
  };
}

export function createDemoReading(
  form: ReadingForm,
  samples: Int16Array | null,
  now: Date,
): ReadingResult {
  const measuredMs = samplesToMs(samples?.length ?? 0);
  const fallbackWords = form.mode === "open" ? 28 : form.wordCount;
  const durationMs = form.durationMs ?? (measuredMs || fallbackWords * ESTIMATED_MS_PER_WORD);
  const assessment =
    form.mode === "open"
      ? assessOpenDemo(form.accent, durationMs)
      : assessDemo(form.paragraph, form.accent, durationMs);
  return composeResult(form, assessment, "demo", durationMs, now);
}

export async function createReading(request: Request, context: ReadingContext): Promise<Response> {
  const form = await readForm(request);
  if (form instanceof Response) return form;
  const { config, fetchImpl } = context;
  const samples = decodeWav(new Uint8Array(await form.audio.arrayBuffer()));
  if (!config.azure) return Response.json(createDemoReading(form, samples, context.now()));
  if (!samples || samples.length === 0) {
    return invalid("audio_invalid", "The recording must be an uncompressed WAV file.");
  }

  const wav = encodeWav(samples);
  let assessment: SpeechAssessment;
  try {
    if (form.mode === "open") {
      const astraTranscript = config.astra
        ? await transcribeWithAstra({
            audioWav: wav,
            accent: form.accent,
            config: config.astra,
            fetchImpl,
          })
        : null;
      assessment = await assessWithAzure({
        samples,
        paragraph: astraTranscript,
        accent: form.accent,
        credentials: config.azure,
        fetchImpl,
        isOpen: true,
      });
      if (astraTranscript && assessment.tooLittleSpeech) {
        assessment = await assessWithAzure({
          samples,
          paragraph: null,
          accent: form.accent,
          credentials: config.azure,
          fetchImpl,
          isOpen: true,
        });
      }
    } else {
      assessment = await assessWithAzure({
        samples,
        paragraph: form.paragraph,
        accent: form.accent,
        credentials: config.azure,
        fetchImpl,
      });
    }
  } catch (error) {
    if (!(error instanceof AzureUnavailableError)) throw error;
    console.warn(`Azure Speech: ${error.message}`);
    return errorResponse(502, {
      error: "azure_unavailable",
      message: "Azure didn't answer. Your recording is kept.",
      retryable: true,
    });
  }

  const durationMs = samplesToMs(samples.length);
  const result = composeResult(form, assessment, "azure", durationMs, context.now());
  if (result.tooLittleSpeech) return Response.json(result);

  const editorNote = await writeEditorNote(config.llm, { ...result, audioWav: wav }, fetchImpl);
  const saved = await context.store().save({
    result: { ...result, editorNote },
    wordCount: countWords(result.paragraph),
    samples: extractSamples(result.words),
    audio: wav,
  });
  return Response.json(saved);
}
