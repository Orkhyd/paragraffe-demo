import { scoreToBand } from "../../shared/scoring";
import type { Accent, PhonemeAssessment, WordAssessment } from "../../shared/types";
import {
  type AlignmentStep,
  alignWords,
  pronounceToken,
  type ReferenceToken,
  tokenizeParagraph,
} from "./align";
import { addedWord, average, omittedWord, type SpeechAssessment, toScore } from "./assessment";
import {
  areSameSound,
  assemble,
  canonicalSymbol,
  isVowel,
  type Pronunciation,
  stressedVowelIndex,
} from "./phonology";
import {
  encodeWav,
  SAMPLE_RATE,
  type SampleRange,
  samplesToMs,
  speechThreshold,
  splitAtPauses,
  trimToSpeech,
} from "./wav";

const REQUEST_TIMEOUT_MS = 45_000;
const TICKS_PER_MS = 10_000;
const MAX_UTTERANCES_PER_RANGE = 8;
const MIN_REMAINDER_SAMPLES = SAMPLE_RATE * 0.6;
const SILENT_STATUSES = new Set([
  "NoMatch",
  "InitialSilenceTimeout",
  "BabbleTimeout",
  "EndOfDictation",
]);

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AzureCredentials {
  key: string;
  region: string;
}

export interface AzureRequest {
  samples: Int16Array;
  paragraph: string | null;
  accent: Accent;
  credentials: AzureCredentials;
  fetchImpl: FetchLike;
  isOpen?: boolean;
}

export class AzureUnavailableError extends Error {}

type ScoreName =
  "AccuracyScore" | "FluencyScore" | "ProsodyScore" | "CompletenessScore" | "PronScore";

interface AzureCandidate {
  Phoneme?: string;
  Score?: number;
}

interface AzureScores extends Partial<Record<ScoreName, number>> {
  ErrorType?: string;
  NBestPhonemes?: AzureCandidate[];
}

interface AzureScored extends AzureScores {
  PronunciationAssessment?: AzureScores;
}

interface AzurePhoneme extends AzureScored {
  Phoneme?: string;
}

interface AzureWord extends AzureScored {
  Word?: string;
  Offset?: number | string;
  Duration?: number | string;
  Phonemes?: AzurePhoneme[];
}

interface AzureHypothesis extends AzureScored {
  Display?: string;
  Words?: AzureWord[];
}

interface AzureResponse {
  RecognitionStatus?: string;
  DisplayText?: string;
  Offset?: number | string;
  Duration?: number | string;
  NBest?: AzureHypothesis[];
}

interface HeardPhoneme {
  name: string;
  score: number;
  heard: string | null;
}

interface HeardWord {
  text: string;
  isInsertion: boolean;
  accuracy: number;
  offsetMs: number;
  durationMs: number;
  phonemes: HeardPhoneme[];
}

interface Utterance {
  displayText: string;
  words: HeardWord[];
  accuracy: number | undefined;
  fluency: number | undefined;
  prosody: number | undefined;
  speechMs: number;
  endMs: number;
}

function readScore(source: AzureScored, name: ScoreName): number | undefined {
  const value = source[name] ?? source.PronunciationAssessment?.[name];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function ticksToMs(value: number | string | undefined): number {
  const ticks = Number(value ?? 0);
  return Number.isFinite(ticks) ? Math.round(ticks / TICKS_PER_MS) : 0;
}

function assessmentHeader(paragraph: string | null, accent: Accent, enableMiscue: boolean): string {
  const isAmerican = accent === "en-US";
  return Buffer.from(
    JSON.stringify({
      ReferenceText: paragraph ?? "",
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      Dimension: "Comprehensive",
      EnableMiscue: enableMiscue ? "True" : "False",
      PhonemeAlphabet: "IPA",
      ...(isAmerican ? { NBestPhonemeCount: 5 } : {}),
      EnableProsodyAssessment: isAmerican ? "True" : "False",
    }),
  ).toString("base64");
}

async function recognize(request: AzureRequest, samples: Int16Array): Promise<AzureResponse> {
  const { paragraph, accent, credentials, fetchImpl, isOpen } = request;
  const enableMiscue = paragraph !== null && !isOpen;
  const url = `https://${credentials.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${accent}&format=detailed`;
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        "Ocp-Apim-Subscription-Key": credentials.key,
        "Pronunciation-Assessment": assessmentHeader(paragraph, accent, enableMiscue),
      },
      body: encodeWav(samples),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new AzureUnavailableError(`HTTP ${response.status}`);
    return (await response.json()) as AzureResponse;
  } catch (error) {
    if (error instanceof AzureUnavailableError) throw error;
    throw new AzureUnavailableError(error instanceof Error ? error.name : "unknown error");
  }
}

function parsePhoneme(phoneme: AzurePhoneme): HeardPhoneme {
  const name = phoneme.Phoneme ? canonicalSymbol(phoneme.Phoneme) : "";
  const candidates = phoneme.NBestPhonemes ?? phoneme.PronunciationAssessment?.NBestPhonemes ?? [];
  const best = candidates.toSorted((left, right) => (right.Score ?? 0) - (left.Score ?? 0))[0];
  const spoken = best?.Phoneme ? canonicalSymbol(best.Phoneme) : null;
  return {
    name,
    score: toScore(readScore(phoneme, "AccuracyScore") ?? 0),
    heard: spoken && name && !areSameSound(spoken, name) ? spoken : null,
  };
}

function parseWord(word: AzureWord, baseMs: number): HeardWord {
  const accuracy = readScore(word, "AccuracyScore");
  if (accuracy === undefined) throw new AzureUnavailableError("missing word scores");
  return {
    text: word.Word ?? "",
    isInsertion: (word.ErrorType ?? word.PronunciationAssessment?.ErrorType) === "Insertion",
    accuracy,
    offsetMs: baseMs + ticksToMs(word.Offset),
    durationMs: ticksToMs(word.Duration),
    phonemes: (word.Phonemes ?? []).map(parsePhoneme),
  };
}

function parseUtterance(response: AzureResponse, baseMs: number): Utterance | null {
  const status = response.RecognitionStatus ?? "";
  if (SILENT_STATUSES.has(status)) return null;
  if (status !== "Success") throw new AzureUnavailableError(`status ${status || "missing"}`);
  const hypothesis = response.NBest?.[0];
  const words = (hypothesis?.Words ?? [])
    .filter((word) => (word.ErrorType ?? word.PronunciationAssessment?.ErrorType) !== "Omission")
    .map((word) => parseWord(word, baseMs));
  const first = words[0];
  const last = words.at(-1);
  if (!hypothesis || !first || !last) return null;
  const lastEndMs = last.offsetMs + last.durationMs;
  const displayText =
    (hypothesis.Display ?? response.DisplayText ?? "").trim() ||
    words.map(({ text }) => text).join(" ");
  return {
    displayText,
    words,
    accuracy: readScore(hypothesis, "AccuracyScore"),
    fluency: readScore(hypothesis, "FluencyScore"),
    prosody: readScore(hypothesis, "ProsodyScore"),
    speechMs: Math.max(1, lastEndMs - first.offsetMs),
    endMs: Math.max(lastEndMs, baseMs + ticksToMs(response.Offset) + ticksToMs(response.Duration)),
  };
}

async function assessRange(
  request: AzureRequest,
  range: SampleRange,
  threshold: number,
): Promise<Utterance[]> {
  const utterances: Utterance[] = [];
  let current = range;
  while (utterances.length < MAX_UTTERANCES_PER_RANGE) {
    const audio = request.samples.subarray(current.start, current.end);
    const utterance = parseUtterance(await recognize(request, audio), samplesToMs(current.start));
    if (!utterance) break;
    utterances.push(utterance);
    const covered = Math.round((utterance.endMs / 1000) * SAMPLE_RATE);
    if (covered <= current.start || covered >= range.end) break;
    const remainder = trimToSpeech(request.samples, { start: covered, end: range.end }, threshold);
    if (!remainder || remainder.end - remainder.start < MIN_REMAINDER_SAMPLES) break;
    current = remainder;
  }
  return utterances;
}

async function listen(request: AzureRequest): Promise<Utterance[]> {
  const threshold = speechThreshold(request.samples);
  const ranges = splitAtPauses(request.samples);
  const voiced = ranges.flatMap((range) => trimToSpeech(request.samples, range, threshold) ?? []);
  const targets = voiced.length > 0 ? voiced : ranges.slice(0, 1);
  const results = await Promise.all(targets.map((range) => assessRange(request, range, threshold)));
  return results.flat();
}

function applyStress(names: readonly string[], target: Pronunciation): Pronunciation {
  const targetIndex = stressedVowelIndex(target.ipa, target.symbols);
  const ordinal =
    targetIndex === null ? 0 : target.symbols.slice(0, targetIndex).filter(isVowel).length;
  const vowels = names.flatMap((name, index) => (isVowel(name) ? [index] : []));
  const stressed = vowels[Math.min(ordinal, vowels.length - 1)];
  return assemble(names.map((symbol, index) => ({ symbol, primary: index === stressed })));
}

function describePhonemes(
  heard: readonly HeardPhoneme[],
  word: string,
  accent: Accent,
): { ipa: string; phonemes: PhonemeAssessment[] } {
  const target = pronounceToken(word, accent);
  const isNamed = accent === "en-US" && heard.length > 0 && heard.every(({ name }) => name !== "");
  const { ipa, symbols } = isNamed
    ? applyStress(
        heard.map(({ name }) => name),
        target,
      )
    : target;
  if (symbols.length !== heard.length) return { ipa, phonemes: [] };
  return {
    ipa,
    phonemes: heard.map(({ score, heard: spoken }, index) => ({
      symbol: symbols[index] ?? "",
      score,
      heard: isNamed ? spoken : null,
      trapFamily: null,
    })),
  };
}

function matchedWord(
  index: number,
  token: ReferenceToken,
  heard: readonly HeardWord[],
  accent: Accent,
): WordAssessment {
  const accuracyScore = toScore(average(heard.map(({ accuracy }) => accuracy)));
  const offsetMs = Math.min(...heard.map((word) => word.offsetMs));
  const endMs = Math.max(...heard.map((word) => word.offsetMs + word.durationMs));
  return {
    index,
    ...token,
    mark: scoreToBand(accuracyScore),
    accuracyScore,
    offsetMs,
    durationMs: endMs - offsetMs,
    ...describePhonemes(
      heard.flatMap(({ phonemes }) => phonemes),
      token.word,
      accent,
    ),
    trapFamily: null,
    articulationNote: null,
  };
}

function scoredSpokenWord(index: number, spoken: HeardWord, accent: Accent): WordAssessment {
  const leadingPunctuation = spoken.text.match(/^[^\p{L}\p{N}]*/u)?.[0] ?? "";
  const trailingPunctuation = spoken.text.match(/[^\p{L}\p{N}]*$/u)?.[0] ?? "";
  const core = spoken.text.slice(
    leadingPunctuation.length,
    spoken.text.length - trailingPunctuation.length,
  );
  return matchedWord(
    index,
    { word: core || spoken.text, leadingPunctuation, trailingPunctuation },
    [spoken],
    accent,
  );
}

function toOpenWordAssessments(
  transcript: string,
  tokens: readonly ReferenceToken[],
  heard: readonly HeardWord[],
  accent: Accent,
): { paragraph: string; words: WordAssessment[] } {
  const steps = alignWords(
    tokens.map(({ word }) => word),
    heard.map(({ text }) => ({ text, isInsertion: false })),
  );
  const words: WordAssessment[] = [];
  let exact = true;
  for (const step of steps) {
    if (step.kind === "omitted") {
      exact = false;
      continue;
    }
    if (step.kind === "added") {
      const spoken = heard[step.spoken];
      if (!spoken) continue;
      exact = false;
      words.push(scoredSpokenWord(words.length, spoken, accent));
      continue;
    }
    const token = tokens[step.token];
    if (!token) continue;
    const spoken = step.spoken.flatMap((position) => heard[position] ?? []);
    words.push(matchedWord(words.length, token, spoken, accent));
  }
  const paragraph = exact
    ? transcript
    : words
        .map((word) => word.leadingPunctuation + word.word + word.trailingPunctuation)
        .join(" ")
        .trim();
  return { paragraph, words };
}

function toWordAssessments(
  steps: readonly AlignmentStep[],
  tokens: readonly ReferenceToken[],
  heard: readonly HeardWord[],
  accent: Accent,
): WordAssessment[] {
  return steps.flatMap((step, index): WordAssessment[] => {
    if (step.kind === "added") {
      const spoken = heard[step.spoken];
      return spoken ? [addedWord(index, spoken, accent)] : [];
    }
    const token = tokens[step.token];
    if (!token) return [];
    if (step.kind === "omitted") return [omittedWord(index, token, accent)];
    const spoken = step.spoken.flatMap((position) => heard[position] ?? []);
    return [matchedWord(index, token, spoken, accent)];
  });
}

function weightedScore(
  utterances: readonly Utterance[],
  select: (utterance: Utterance) => number | undefined,
): number | null {
  let total = 0;
  let weight = 0;
  for (const utterance of utterances) {
    const score = select(utterance);
    if (score === undefined) continue;
    total += score * utterance.speechMs;
    weight += utterance.speechMs;
  }
  return weight > 0 ? toScore(total / weight) : null;
}

export async function assessWithAzure(request: AzureRequest): Promise<SpeechAssessment> {
  const { accent } = request;
  const isOpen = request.isOpen ?? request.paragraph === null;
  const utterances = await listen(request);
  const isSingleUtterance = utterances.length === 1;
  const heard = utterances.flatMap(({ words }) => words);

  if (isOpen) {
    if (heard.length === 0) {
      return {
        paragraph: "",
        words: [],
        scores: { accuracy: 0, fluency: 0, completeness: null, prosody: null },
        tooLittleSpeech: { heardWords: 0, totalWords: 0 },
      };
    }
    const transcript =
      request.paragraph ??
      utterances
        .map(({ displayText }) => displayText)
        .filter(Boolean)
        .join(" ")
        .trim();
    const tokens = tokenizeParagraph(transcript);
    const { paragraph, words } = toOpenWordAssessments(transcript, tokens, heard, accent);
    const accuracies = words.flatMap(({ accuracyScore }) => accuracyScore ?? []);
    const fluency = weightedScore(utterances, (utterance) => utterance.fluency);
    if (accuracies.length > 0 && fluency === null)
      throw new AzureUnavailableError("missing scores");
    return {
      paragraph,
      words,
      scores: {
        accuracy: toScore(
          (isSingleUtterance ? utterances[0]?.accuracy : undefined) ?? average(accuracies),
        ),
        fluency: fluency ?? 0,
        completeness: null,
        prosody: accent === "en-US" ? weightedScore(utterances, (item) => item.prosody) : null,
      },
      tooLittleSpeech: accuracies.length === 0 ? { heardWords: 0, totalWords: 0 } : null,
    };
  }

  const tokens = tokenizeParagraph(request.paragraph ?? "");
  const steps = alignWords(
    tokens.map(({ word }) => word),
    heard.map(({ text, isInsertion }) => ({
      text,
      isInsertion: isSingleUtterance && isInsertion,
    })),
  );
  const words = toWordAssessments(steps, tokens, heard, accent);
  const accuracies = words.flatMap(({ accuracyScore }) => accuracyScore ?? []);
  const heardWords = accuracies.length;
  const required = Math.min(tokens.length, Math.max(3, Math.ceil(tokens.length * 0.25)));
  const fluency = weightedScore(utterances, (utterance) => utterance.fluency);
  if (heardWords > 0 && fluency === null) throw new AzureUnavailableError("missing scores");

  return {
    words,
    scores: {
      accuracy: toScore(
        (isSingleUtterance ? utterances[0]?.accuracy : undefined) ?? average(accuracies),
      ),
      fluency: fluency ?? 0,
      completeness: toScore((heardWords / tokens.length) * 100),
      prosody: accent === "en-US" ? weightedScore(utterances, (item) => item.prosody) : null,
    },
    tooLittleSpeech: heardWords < required ? { heardWords, totalWords: tokens.length } : null,
  };
}
