import { scoreToBand } from "../../shared/scoring";
import type {
  Drill,
  PhonemeAssessment,
  ReadingResult,
  TrapFamilyId,
  WordAssessment,
  WordMark,
} from "../../shared/types";

const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const MAX_SKIPPED_WORDS = 3;
const MAX_TITLE_WORDS = 6;

export type IpaDisplay = "marked" | "all" | "off";

export interface WordPiece {
  wordIndex: number;
  text: string;
}

export type Piece = string | WordPiece;

export interface GlossPart {
  text: string;
  failed: boolean;
}

export const MARK_LABELS: Record<WordMark, string> = {
  strong: "Well said",
  work: "Needs work",
  missed: "Missed",
  omitted: "Omitted",
  added: "Added",
};

function fold(text: string): string {
  return text.toLowerCase().replaceAll("’", "'");
}

function countGapWords(text: string): number {
  return text.split(/\s+/).filter((part) => WORD_CHARACTER.test(part)).length;
}

export function layoutReading(paragraph: string, words: readonly WordAssessment[]): Piece[][] {
  const tokens: Piece[][] = [];
  const folded = fold(paragraph);
  let current: Piece[] = [];
  let cursor = 0;

  const closeToken = () => {
    if (current.length > 0) tokens.push(current);
    current = [];
  };
  const addText = (text: string) => {
    for (const part of text.split(/(\s+)/)) {
      if (part === "") continue;
      if (part.trim() === "") closeToken();
      else current.push(part);
    }
  };
  const addOwnToken = (pieces: Piece[]) => {
    closeToken();
    tokens.push(pieces.filter((piece) => piece !== ""));
  };

  for (const [wordIndex, word] of words.entries()) {
    if (word.mark === "added") {
      const tail = paragraph.slice(cursor).match(/^\S*/)?.[0] ?? "";
      if (cursor > 0 && !WORD_CHARACTER.test(tail)) {
        addText(tail);
        cursor += tail.length;
      }
      addOwnToken([{ wordIndex, text: word.word }]);
      continue;
    }
    const start = folded.indexOf(fold(word.word), cursor);
    if (start < 0 || countGapWords(paragraph.slice(cursor, start)) > MAX_SKIPPED_WORDS) {
      addOwnToken([
        word.leadingPunctuation,
        { wordIndex, text: word.word },
        word.trailingPunctuation,
      ]);
      continue;
    }
    addText(paragraph.slice(cursor, start));
    cursor = start + word.word.length;
    current.push({ wordIndex, text: paragraph.slice(start, cursor) });
  }
  addText(paragraph.slice(cursor));
  closeToken();
  return tokens;
}

export function normalizePastedText(text: string): string {
  return text.replace(/­|​|﻿/g, "").replace(/\s+/g, " ").trim();
}

export function titleFromText(text: string): string {
  const words = text.split(" ");
  const start = words.slice(0, MAX_TITLE_WORDS).join(" ");
  return words.length > MAX_TITLE_WORDS ? `${start.replace(/[^\p{L}\p{N}]+$/u, "")}…` : start;
}

export function isMarked(word: WordAssessment): boolean {
  return word.mark !== "strong";
}

function lowestScoring(words: readonly WordAssessment[], mark: WordMark): number | null {
  let lowest: number | null = null;
  let lowestScore = Number.POSITIVE_INFINITY;
  for (const [index, word] of words.entries()) {
    const score = word.accuracyScore ?? 100;
    if (word.mark !== mark || score >= lowestScore) continue;
    lowest = index;
    lowestScore = score;
  }
  return lowest;
}

export function weakestWord(words: readonly WordAssessment[]): number | null {
  return lowestScoring(words, "missed") ?? lowestScoring(words, "work");
}

export function lowestSound(words: readonly WordAssessment[]): PhonemeAssessment | null {
  return words
    .filter(({ mark }) => mark !== "omitted" && mark !== "added")
    .flatMap(({ phonemes }) => phonemes)
    .filter(({ symbol }) => symbol !== "")
    .reduce<PhonemeAssessment | null>(
      (lowest, phoneme) => (lowest && lowest.score <= phoneme.score ? lowest : phoneme),
      null,
    );
}

export function findDrillForSound(
  drills: readonly Drill[],
  symbol: string,
  family: TrapFamilyId | null,
): Drill | null {
  const targeting = drills.filter(({ targetSounds }) => targetSounds.includes(symbol));
  return (
    targeting.find(({ trapFamily }) => trapFamily === family) ??
    targeting[0] ??
    drills.find(({ trapFamily }) => trapFamily === family) ??
    null
  );
}

export function glossedWords(
  words: readonly WordAssessment[],
  display: IpaDisplay,
): ReadonlySet<number> {
  if (display === "off") return new Set();
  const marked = words.filter(({ mark }) => mark === "work" || mark === "missed").length;
  const isCrowded = marked * 3 > words.length;
  const isGlossed = ({ ipa, mark }: WordAssessment) => {
    if (ipa === "") return false;
    return display === "all" || mark === "missed" || (mark === "work" && !isCrowded);
  };
  return new Set(words.flatMap((word, index) => (isGlossed(word) ? [index] : [])));
}

function failedPhonemes(word: WordAssessment): ReadonlySet<PhonemeAssessment> {
  if (word.mark !== "missed" && word.mark !== "work") return new Set();
  const failed = word.phonemes.filter(({ score }) => {
    const band = scoreToBand(score);
    return word.mark === "missed" ? band === "missed" : band !== "strong";
  });
  if (failed.length > 0) return new Set(failed);
  const lowest = word.phonemes.toSorted((a, b) => a.score - b.score)[0];
  return new Set(lowest && scoreToBand(lowest.score) !== "strong" ? [lowest] : []);
}

export function glossParts(word: WordAssessment): GlossPart[] {
  const failed = failedPhonemes(word);
  const parts: GlossPart[] = [];
  let searched = 0;
  let written = 0;
  for (const phoneme of word.phonemes) {
    const start = phoneme.symbol === "" ? -1 : word.ipa.indexOf(phoneme.symbol, searched);
    if (start < 0) continue;
    searched = start + phoneme.symbol.length;
    if (!failed.has(phoneme)) continue;
    if (start > written) parts.push({ text: word.ipa.slice(written, start), failed: false });
    parts.push({ text: phoneme.symbol, failed: true });
    written = searched;
  }
  if (written < word.ipa.length) parts.push({ text: word.ipa.slice(written), failed: false });
  return parts;
}

export function penPositions(words: readonly WordAssessment[]): ReadonlyMap<number, number> {
  const marked = words.flatMap((word, index) => (isMarked(word) ? [index] : []));
  const last = Math.max(1, marked.length - 1);
  return new Map(marked.map((index, order) => [index, order / last]));
}

export function nextMarkedWord(
  words: readonly WordAssessment[],
  from: number | null,
  direction: 1 | -1,
): number | null {
  const origin = from ?? (direction === 1 ? -1 : words.length);
  for (let step = 1; step <= words.length; step++) {
    const index = (origin + direction * step + words.length * 2) % words.length;
    const word = words[index];
    if (word && isMarked(word)) return index;
  }
  return null;
}

export function describeWord(word: WordAssessment): string {
  const label = MARK_LABELS[word.mark].toLowerCase();
  const isScored = word.mark !== "omitted" && word.accuracyScore !== null;
  const score = isScored ? `, ${Math.round(word.accuracyScore ?? 0)} out of 100` : "";
  return `${word.word}, ${label}${score}`;
}

export function announceScores({ scores, words, isDemo }: ReadingResult): string {
  const missed = words.filter(({ mark }) => mark === "missed").length;
  const work = words.filter(({ mark }) => mark === "work").length;
  const opening = isDemo ? "Sample reading scored." : "Reading scored.";
  const missedText = `${missed} ${missed === 1 ? "word" : "words"} missed`;
  const workText = `${work} ${work === 1 ? "needs" : "need"} work`;
  return `${opening} Accuracy ${Math.round(scores.accuracy)}. ${missedText}, ${workText}.`;
}
