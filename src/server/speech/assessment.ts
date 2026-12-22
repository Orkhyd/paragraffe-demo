import type {
  Accent,
  ReadingScores,
  TooLittleSpeechInfo,
  WordAssessment,
} from "../../shared/types";
import { pronounceToken, type ReferenceToken } from "./align";

export interface SpeechAssessment {
  paragraph?: string;
  words: WordAssessment[];
  scores: ReadingScores;
  tooLittleSpeech: TooLittleSpeechInfo | null;
}

export function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function toScore(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function omittedWord(index: number, token: ReferenceToken, accent: Accent): WordAssessment {
  return {
    index,
    ...token,
    mark: "omitted",
    accuracyScore: null,
    offsetMs: null,
    durationMs: null,
    ipa: pronounceToken(token.word, accent).ipa,
    phonemes: [],
    trapFamily: null,
    articulationNote: null,
  };
}

export function addedWord(
  index: number,
  spoken: { text: string; offsetMs: number; durationMs: number },
  accent: Accent,
): WordAssessment {
  return {
    index,
    word: spoken.text,
    leadingPunctuation: "",
    trailingPunctuation: "",
    mark: "added",
    accuracyScore: null,
    offsetMs: spoken.offsetMs,
    durationMs: spoken.durationMs,
    ipa: pronounceToken(spoken.text, accent).ipa,
    phonemes: [],
    trapFamily: null,
    articulationNote: null,
  };
}
