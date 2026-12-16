import type { WordAssessment } from "../../shared/types";

const LINGER_MS = 150;
const STEP_TOLERANCE_MS = 30;
const STEP_WITHOUT_WORDS_MS = 1000;
export const WORD_CONTEXT_MS = 150;

type TimedWord = WordAssessment & { offsetMs: number; durationMs: number };

export function hasAudio(word: WordAssessment | undefined): word is TimedWord {
  return word !== undefined && word.offsetMs !== null && word.durationMs !== null;
}

export function wordAt(words: readonly WordAssessment[], positionMs: number): number | null {
  let current: number | null = null;
  let currentOffset = Number.NEGATIVE_INFINITY;
  let currentEnd = 0;
  for (const [index, word] of words.entries()) {
    if (!hasAudio(word) || word.offsetMs > positionMs || word.offsetMs < currentOffset) continue;
    current = index;
    currentOffset = word.offsetMs;
    currentEnd = word.offsetMs + word.durationMs;
  }
  return positionMs < currentEnd + LINGER_MS ? current : null;
}

export function wordSpan(word: TimedWord, totalMs: number): { startMs: number; endMs: number } {
  return {
    startMs: Math.max(0, word.offsetMs - WORD_CONTEXT_MS),
    endMs: Math.min(totalMs, word.offsetMs + word.durationMs + WORD_CONTEXT_MS),
  };
}

export function stepByWord(
  words: readonly WordAssessment[],
  positionMs: number,
  direction: 1 | -1,
  totalMs: number,
): number {
  const offsets = words
    .filter(hasAudio)
    .map(({ offsetMs }) => offsetMs)
    .toSorted((a, b) => a - b);
  if (offsets.length === 0) {
    return Math.max(0, Math.min(totalMs, positionMs + direction * STEP_WITHOUT_WORDS_MS));
  }
  if (direction === 1) {
    return offsets.find((offset) => offset > positionMs + STEP_TOLERANCE_MS) ?? positionMs;
  }
  return offsets.findLast((offset) => offset < positionMs - STEP_TOLERANCE_MS) ?? 0;
}
