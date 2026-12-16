import { normalizeIpa } from "../../shared/scoring";
import type { PhonemeExample, TrapFamilyId, WordAssessment } from "../../shared/types";
import { stressedVowelIndex } from "../speech/phonology";

export interface TrackedSound {
  key: string;
  symbol: string;
  trapFamily: TrapFamilyId;
  examples: PhonemeExample[];
  recommendedDrillId: string;
}

export interface PhonemeSample {
  symbolKey: string;
  symbol: string;
  trapFamily: TrapFamilyId;
  score: number;
  word: string;
}

function track(
  trapFamily: TrapFamilyId,
  rawSymbol: string,
  recommendedDrillId: string,
  ...examples: [word: string, highlight: string][]
): TrackedSound {
  const symbol = normalizeIpa(rawSymbol);
  return {
    key: `${trapFamily}:${symbol}`,
    symbol,
    trapFamily,
    examples: examples.map(([word, highlight]) => ({ word, highlight })),
    recommendedDrillId,
  };
}

export const TRACKED_SOUNDS: readonly TrackedSound[] = [
  track("th", "θ", "house-on-the-hill", ["thought", "th"], ["south", "th"]),
  track("th", "ð", "thirty-three-things", ["together", "th"], ["brother", "th"]),
  track("h", "h", "half-past-eight", ["house", "h"], ["behind", "h"]),
  track("i-vowel", "ɪ", "sheep-on-the-evening-ship", ["ship", "i"], ["window", "i"]),
  track("i-vowel", "iː", "seat-by-the-window", ["sheep", "ee"], ["leave", "ea"]),
  track("stress", "ˈ", "photographers-hotel", ["hotel", "tel"], ["develop", "vel"]),
  track("ed", "t", "what-the-gardener-finished", ["walked", "ed"], ["stopped", "ed"]),
  track("ed", "d", "what-the-gardener-finished", ["cleaned", "ed"], ["pulled", "ed"]),
  track("ed", "ɪd", "what-the-gardener-finished", ["wanted", "ed"], ["crowded", "ed"]),
  track("r", "ɹ", "road-to-the-river", ["road", "r"], ["bread", "r"]),
  track("dark-l", "ɫ", "still-cold-world", ["still", "ll"], ["world", "l"]),
];

const SOUND_BY_KEY = new Map(TRACKED_SOUNDS.map((sound) => [sound.key, sound]));

export function extractSamples(words: readonly WordAssessment[]): PhonemeSample[] {
  return words.flatMap(({ word, ipa, phonemes }) => {
    const samples: PhonemeSample[] = [];
    const add = (key: string, score: number) => {
      const sound = SOUND_BY_KEY.get(key);
      if (!sound) return;
      const { symbol, trapFamily } = sound;
      samples.push({ symbolKey: key, symbol, trapFamily, score, word });
    };

    for (const { symbol, score, trapFamily } of phonemes) {
      if (trapFamily !== "ed") add(`${trapFamily}:${symbol}`, score);
    }
    const ending = phonemes.filter(({ trapFamily }) => trapFamily === "ed");
    if (ending.length > 0) {
      const total = ending.reduce((sum, { score }) => sum + score, 0);
      const symbol = ending.length === 2 ? "ɪd" : ending[0]?.symbol;
      add(`ed:${symbol}`, Math.round(total / ending.length));
    }
    const stressed = stressedVowelIndex(
      ipa,
      phonemes.map(({ symbol }) => symbol),
    );
    const nucleus = stressed === null ? undefined : phonemes[stressed];
    if (nucleus) add("stress:ˈ", nucleus.score);
    return samples;
  });
}
