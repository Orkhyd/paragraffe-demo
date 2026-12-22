import { normalizeIpa } from "../../shared/scoring";
import { SOUND_EXAMPLES, stressedVowelIndex } from "../../shared/sounds";
import type { PhonemeExample, TrapFamilyId, WordAssessment } from "../../shared/types";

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
): TrackedSound {
  const symbol = normalizeIpa(rawSymbol);
  return {
    key: `${trapFamily}:${symbol}`,
    symbol,
    trapFamily,
    examples: [...(SOUND_EXAMPLES[symbol] ?? [])],
    recommendedDrillId,
  };
}

export const TRACKED_SOUNDS: readonly TrackedSound[] = [
  track("th", "θ", "house-on-the-hill"),
  track("th", "ð", "thirty-three-things"),
  track("h", "h", "half-past-eight"),
  track("i-vowel", "ɪ", "sheep-on-the-evening-ship"),
  track("i-vowel", "iː", "seat-by-the-window"),
  track("stress", "ˈ", "photographers-hotel"),
  track("ed", "t", "what-the-gardener-finished"),
  track("ed", "d", "what-the-gardener-finished"),
  track("ed", "ɪd", "what-the-gardener-finished"),
  track("r", "ɹ", "road-to-the-river"),
  track("dark-l", "ɫ", "still-cold-world"),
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
