import type { WordAssessment } from "../../shared/types";

const LINGER_MS = 150;
const STEP_TOLERANCE_MS = 30;
const STEP_WITHOUT_WORDS_MS = 1000;
const LEAD_IN_MAX_MS = 1500;
const PAUSE_BREAK_MS = 500;
const START_PAD_MS = 40;
const END_PAD_MS = 70;
const SENTENCE_END = /[.!?]/;

export type TimedWord = WordAssessment & { offsetMs: number; durationMs: number };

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

export function paddedSpan(
  first: TimedWord,
  last: TimedWord,
  totalMs: number,
): { startMs: number; endMs: number } {
  return {
    startMs: Math.max(0, first.offsetMs - START_PAD_MS),
    endMs: Math.min(totalMs, last.offsetMs + last.durationMs + END_PAD_MS),
  };
}

export function wordSpan(
  words: readonly WordAssessment[],
  index: number,
  totalMs: number,
): { startMs: number; endMs: number } | null {
  const target = words[index];
  if (!hasAudio(target)) return null;

  let first = target;
  for (let cursor = index - 1; cursor >= 0; cursor--) {
    const candidate = words[cursor];
    if (!hasAudio(candidate)) continue;
    if (SENTENCE_END.test(candidate.trailingPunctuation)) break;
    const gapMs = first.offsetMs - (candidate.offsetMs + candidate.durationMs);
    if (gapMs > PAUSE_BREAK_MS) break;
    if (target.offsetMs - candidate.offsetMs > LEAD_IN_MAX_MS) break;
    first = candidate;
  }

  return paddedSpan(first, target, totalMs);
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
