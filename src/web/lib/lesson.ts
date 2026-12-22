import { STRONG_THRESHOLD } from "../../shared/scoring";
import {
  isVowel,
  PAST_ENDING_NOTES,
  SOUND_EXAMPLES,
  SOUND_NOTES,
  STRESS_NOTE,
  stressedVowelIndex,
  weakestPhonemeIndex,
} from "../../shared/sounds";
import type { PhonemeExample, TrapFamilyId, WordAssessment } from "../../shared/types";
import { soundShape } from "./mouth";

export type BeatWeight = "strong" | "weak" | "even";

export interface Beat {
  text: string;
  weight: BeatWeight;
}

export interface SoundSide {
  kind: "sound";
  symbol: string;
}

export interface BeatsSide {
  kind: "beats";
  beats: Beat[];
}

interface Side<T extends SoundSide | BeatsSide = SoundSide | BeatsSide> {
  label: string;
  view: T;
  note: string;
}

export interface Lesson {
  aim: Side;
  slip: Side | null;
}

const HEARD_PREFIX = /^It came out close to \/[^/]+\/\. /;
const SINGLE_ONSET = /^(?!ŋ)/;
const CLUSTER_START = /^[pbtdkɡfvθsʃ]$/;
const CLUSTER_END = /^[ɹlwj]$/;

const FRENCH_HABITS: Readonly<Record<string, string>> = {
  θ: "s",
  ð: "z",
  h: "",
  ɪ: "iː",
  ɹ: "ʁ",
  ɝ: "ʁ",
  ɚ: "ʁ",
  ɫ: "l",
  æ: "ɛ",
  ʊ: "uː",
};

const NO_H_NOTE =
  "French has no h, so the word starts straight on its vowel, with no breath before it.";
const LAST_BEAT_NOTE = "French leans on the last syllable, so the strong beat moves to the end.";
const EVEN_BEATS_NOTE = "French gives every syllable the same weight, so no beat stands out.";
const EXTRA_BEAT_NOTE = "The ending is read as it is written and becomes a syllable of its own.";

function onsetSize(cluster: readonly string[]): number {
  const last = cluster.at(-1);
  if (!last || !SINGLE_ONSET.test(last)) return 0;
  const isCluster = CLUSTER_END.test(last) && CLUSTER_START.test(cluster.at(-2) ?? "");
  return isCluster ? 2 : 1;
}

export function splitSyllables(symbols: readonly string[]): string[] {
  const nuclei = symbols.flatMap((symbol, index) => (isVowel(symbol) ? [index] : []));
  if (nuclei.length < 2) return [symbols.join("")];
  const starts = nuclei.map((nucleus, order) => {
    const previous = nuclei[order - 1];
    if (previous === undefined) return 0;
    return nucleus - onsetSize(symbols.slice(previous + 1, nucleus));
  });
  return starts.map((start, order) => symbols.slice(start, starts[order + 1]).join(""));
}

function strongBeat({ ipa }: Pick<WordAssessment, "ipa">, symbols: readonly string[]): number {
  const nucleus = stressedVowelIndex(ipa, symbols);
  if (nucleus === null) return 0;
  return symbols.slice(0, nucleus).filter(isVowel).length;
}

function toBeats(syllables: readonly string[], strong: number): Beat[] {
  return syllables.map((text, index) => ({ text, weight: index === strong ? "strong" : "weak" }));
}

function countBeats(count: number): string {
  return `${count} ${count === 1 ? "beat" : "beats"}`;
}

function stressLesson(syllables: readonly string[], strong: number, note: string): Lesson {
  const last = syllables.length - 1;
  const isLast = strong === last;
  return {
    aim: {
      label: "English beat",
      view: { kind: "beats", beats: toBeats(syllables, strong) },
      note,
    },
    slip: {
      label: "French habit",
      view: {
        kind: "beats",
        beats: isLast
          ? syllables.map((text) => ({ text, weight: "even" as const }))
          : toBeats(syllables, last),
      },
      note: isLast ? EVEN_BEATS_NOTE : LAST_BEAT_NOTE,
    },
  };
}

function endingLesson(symbols: readonly string[], strong: number, note: string): Lesson {
  const syllables = splitSyllables(symbols);
  const beats = toBeats(syllables, strong);
  const isSyllabic = symbols.at(-2) === "ɪ" && syllables.length > 1;
  const aim = {
    label: `Aim for ${countBeats(beats.length)}`,
    view: { kind: "beats" as const, beats },
    note,
  };
  if (isSyllabic) return { aim, slip: null };
  const stem = toBeats(splitSyllables(symbols.slice(0, -1)), strong);
  return {
    aim,
    slip: {
      label: `French habit: ${countBeats(stem.length + 1)}`,
      view: { kind: "beats", beats: [...stem, { text: "ɪd", weight: "even" }] },
      note: EXTRA_BEAT_NOTE,
    },
  };
}

function soundName(symbol: string): string {
  return symbol === "" ? "no h" : `/${symbol}/`;
}

function soundLesson(symbol: string, note: string, heard: string | null): Lesson | null {
  if (!soundShape(symbol)) return null;
  const aim: Side = {
    label: `Aim for ${soundName(symbol)}`,
    view: { kind: "sound", symbol },
    note,
  };
  if (heard && heard !== symbol && soundShape(heard)) {
    return {
      aim: { ...aim, note: note.replace(HEARD_PREFIX, "") },
      slip: {
        label: `You said ${soundName(heard)}`,
        view: { kind: "sound", symbol: heard },
        note: `It came out close to ${soundName(heard)}. ${soundShape(heard)?.how ?? ""}`,
      },
    };
  }
  const habit = FRENCH_HABITS[symbol];
  if (habit === undefined) return { aim, slip: null };
  return {
    aim,
    slip: {
      label: `French habit: ${soundName(habit)}`,
      view: { kind: "sound", symbol: habit },
      note:
        habit === ""
          ? NO_H_NOTE
          : `French speakers often say ${soundName(habit)} here. ${soundShape(habit)?.how ?? ""}`,
    },
  };
}

function withoutSlip(lesson: Lesson | null): Lesson | null {
  return lesson && { ...lesson, slip: null };
}

export function weakestSound({ phonemes }: Pick<WordAssessment, "phonemes">): number | null {
  const index = weakestPhonemeIndex(phonemes);
  return phonemes[index]?.symbol ? index : null;
}

export function lessonForSound(word: WordAssessment, index: number): Lesson | null {
  const phoneme = word.phonemes[index];
  if (!phoneme) return null;
  const { heard, score, symbol } = phoneme;
  const note = SOUND_NOTES[symbol];
  if (!note) return null;
  const lesson = soundLesson(symbol, note, heard);
  return score >= STRONG_THRESHOLD ? withoutSlip(lesson) : lesson;
}

export function lessonForWord(word: WordAssessment): Lesson | null {
  const { articulationNote, ipa, mark, phonemes, trapFamily } = word;
  if (mark === "omitted" || mark === "added") return null;
  const weakest = weakestSound(word);
  if (mark === "strong") return weakest === null ? null : lessonForSound(word, weakest);
  if (articulationNote === null) return null;
  const symbols = phonemes.map(({ symbol }) => symbol);
  const isNamed = symbols.length > 0 && symbols.every((symbol) => symbol !== "");
  if (trapFamily === "stress") {
    if (!isNamed) return null;
    const syllables = splitSyllables(symbols);
    return syllables.length > 1
      ? stressLesson(syllables, strongBeat({ ipa }, symbols), articulationNote)
      : null;
  }
  if (trapFamily === "ed") {
    return isNamed ? endingLesson(symbols, strongBeat({ ipa }, symbols), articulationNote) : null;
  }
  const phoneme = weakest === null ? undefined : phonemes[weakest];
  if (!phoneme || phoneme.score >= STRONG_THRESHOLD) return null;
  return soundLesson(phoneme.symbol, articulationNote, phoneme.heard);
}

export interface TargetSound {
  symbol: string;
  lesson: Lesson;
  example: PhonemeExample | null;
}

const ENDING_EXAMPLES: Readonly<Record<string, readonly string[]>> = {
  t: ["w", "ɔː", "k", "t"],
  d: ["k", "l", "iː", "n", "d"],
  ɪd: ["w", "ɑː", "n", "t", "ɪ", "d"],
};

export function lessonForTarget(symbol: string, family: TrapFamilyId): TargetSound | null {
  const example = SOUND_EXAMPLES[symbol]?.[0] ?? null;
  if (family === "stress") {
    return { symbol, example, lesson: stressLesson(["hoʊ", "tɛl"], 1, STRESS_NOTE) };
  }
  const ending = family === "ed" ? ENDING_EXAMPLES[symbol] : undefined;
  if (ending) {
    const note = PAST_ENDING_NOTES[symbol as keyof typeof PAST_ENDING_NOTES];
    return { symbol, example, lesson: endingLesson(ending, 0, note) };
  }
  const lesson = soundLesson(symbol, SOUND_NOTES[symbol] ?? "", null);
  return lesson && { symbol, example, lesson };
}

export function phraseAround(
  words: readonly WordAssessment[],
  index: number,
  reach = 2,
): { before: string; word: string; after: string } {
  const spell = ({ leadingPunctuation, trailingPunctuation, word }: WordAssessment) =>
    `${leadingPunctuation}${word}${trailingPunctuation}`;
  const isRead = ({ mark }: WordAssessment) => mark !== "added";
  return {
    before: words.slice(0, index).filter(isRead).slice(-reach).map(spell).join(" "),
    word: words[index]?.word ?? "",
    after: words
      .slice(index + 1)
      .filter(isRead)
      .slice(0, reach)
      .map(spell)
      .join(" "),
  };
}
