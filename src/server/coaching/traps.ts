import type { PhonemeAssessment, TrapFamilyId } from "../../shared/types";
import { pastEndingOf } from "../speech/lexicon";
import { isVowel, stressedVowelIndex, syllableCount } from "../speech/phonology";

const FAMILY_BY_SYMBOL: Readonly<Record<string, TrapFamilyId>> = {
  θ: "th",
  ð: "th",
  h: "h",
  ɪ: "i-vowel",
  iː: "i-vowel",
  ɹ: "r",
  ɝ: "r",
  ɚ: "r",
  ɫ: "dark-l",
};

export function trapFamiliesFor(word: string, symbols: readonly string[]): (TrapFamilyId | null)[] {
  const ending = pastEndingOf(word);
  const endsAsExpected = /^[td]$/.test(symbols.at(-1) ?? "");
  const endingStart =
    ending && endsAsExpected ? symbols.length - ending.phonemeCount : symbols.length;
  return symbols.map((symbol, index) =>
    index >= endingStart ? "ed" : (FAMILY_BY_SYMBOL[symbol] ?? null),
  );
}

export function isStressTrap(ipa: string, symbols: readonly string[], index: number): boolean {
  const symbol = symbols[index];
  const syllables = syllableCount(symbols);
  if (!symbol || syllables < 2 || !isVowel(symbol) || FAMILY_BY_SYMBOL[symbol]) return false;
  if (symbol === "ə") return true;
  return syllables > 2 && stressedVowelIndex(ipa, symbols) === index;
}

export function weakestPhonemeIndex(phonemes: readonly PhonemeAssessment[]): number {
  let weakest = -1;
  for (const [index, { score, trapFamily }] of phonemes.entries()) {
    const current = phonemes[weakest];
    const isWeaker = !current || score < current.score;
    const isTrapTie = current?.score === score && !current.trapFamily && trapFamily !== null;
    if (isWeaker || isTrapTie) weakest = index;
  }
  return weakest;
}
