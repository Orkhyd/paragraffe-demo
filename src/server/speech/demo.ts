import { scoreToBand } from "../../shared/scoring";
import type { Accent, PhonemeAssessment, TrapFamilyId, WordAssessment } from "../../shared/types";
import { isStressTrap, trapFamiliesFor } from "../coaching/traps";
import { pronounceToken, type ReferenceToken, tokenizeParagraph } from "./align";
import { average, omittedWord, type SpeechAssessment, toScore } from "./assessment";
import type { Pronunciation } from "./phonology";

const MISSED_SHARE = 0.06;
const WORK_SHARE = 0.08;
const MIN_WORDS_FOR_OMISSION = 40;
const FUNCTION_WORD = /^(?:a|an|the|of|had|and|to|was|in)$/i;

const TRAP_WEIGHTS: Readonly<Record<TrapFamilyId, number>> = {
  th: 1,
  h: 0.9,
  "i-vowel": 0.7,
  stress: 0.8,
  ed: 0.85,
  r: 0.6,
  "dark-l": 0.65,
};

const SUBSTITUTIONS: Readonly<Record<string, string>> = {
  θ: "s",
  ð: "z",
  ɪ: "iː",
  iː: "ɪ",
};

type Target = "strong" | "work" | "missed";

interface Candidate {
  token: ReferenceToken;
  pronunciation: Pronunciation;
  culprit: number;
  difficulty: number;
}

type Random = (...salt: (string | number)[]) => number;

function createRandom(seed: string): Random {
  return (...salt) => Number(BigInt(Bun.hash(`${seed}|${salt.join("|")}`)) % 10_000n) / 10_000;
}

function between(random: number, low: number, high: number): number {
  return Math.round(low + random * (high - low));
}

function toCandidate(
  token: ReferenceToken,
  index: number,
  accent: Accent,
  random: Random,
): Candidate {
  const pronunciation = pronounceToken(token.word, accent);
  const { ipa, symbols } = pronunciation;
  let culprit = -1;
  let difficulty = 0;
  for (const [position, family] of trapFamiliesFor(token.word, symbols).entries()) {
    const isStress = symbols[position] !== "ə" && isStressTrap(ipa, symbols, position);
    const trap = isStress ? "stress" : family;
    const weight = trap ? TRAP_WEIGHTS[trap] : 0;
    if (weight > difficulty) {
      culprit = position;
      difficulty = weight;
    }
  }
  const contentFactor = FUNCTION_WORD.test(token.word) || symbols.length < 3 ? 0.35 : 1;
  return {
    token,
    pronunciation,
    culprit,
    difficulty: difficulty * contentFactor * (0.55 + 0.45 * random("difficulty", index)),
  };
}

function assignTargets(candidates: readonly Candidate[]): Target[] {
  const ranked = candidates
    .map(({ difficulty }, index) => ({ difficulty, index }))
    .filter(({ difficulty }) => difficulty > 0)
    .sort((left, right) => right.difficulty - left.difficulty || left.index - right.index);
  const missed = Math.max(1, Math.round(candidates.length * MISSED_SHARE));
  const work = Math.max(1, Math.round(candidates.length * WORK_SHARE));
  const targets = candidates.map((): Target => "strong");
  const usedWords = new Set<string>();
  for (const { index } of ranked) {
    const key = candidates[index]?.token.word.toLowerCase() ?? "";
    if (usedWords.size >= missed + work) break;
    if (usedWords.has(key)) continue;
    targets[index] = usedWords.size < missed ? "missed" : "work";
    usedWords.add(key);
  }
  return targets;
}

function scorePhonemes(
  { token, pronunciation: { symbols }, culprit }: Candidate,
  target: Target,
  index: number,
  accent: Accent,
  random: Random,
): PhonemeAssessment[] {
  const isPastEnding = trapFamiliesFor(token.word, symbols)[culprit] === "ed";
  return symbols.map((symbol, position) => {
    const roll = random("phoneme", index, position);
    const isCulprit = position === culprit && target !== "strong";
    const isSubstituted = isCulprit && target === "missed" && accent === "en-US" && !isPastEnding;
    const score = isCulprit
      ? between(roll, target === "missed" ? 26 : 52, target === "missed" ? 46 : 69)
      : between(roll, target === "strong" ? 84 : 78, 98);
    return {
      symbol,
      score,
      heard: isSubstituted ? (SUBSTITUTIONS[symbol] ?? null) : null,
      trapFamily: null,
    };
  });
}

function scoreWord(phonemes: readonly PhonemeAssessment[], target: Target): number {
  const scores = phonemes.map(({ score }) => score);
  const mean = average(scores);
  const blended = toScore(Math.min(...scores) * 0.7 + mean * 0.3);
  if (target === "missed") return Math.min(59, blended);
  if (target === "work") return Math.min(79, Math.max(60, blended));
  return toScore(mean);
}

function pauseAfter(trailingPunctuation: string): number {
  if (/[.!?]/.test(trailingPunctuation)) return 5;
  return /[,;:—–-]/.test(trailingPunctuation) ? 2.5 : 0.4;
}

function scheduleWords(
  candidates: readonly Candidate[],
  omitted: number,
  durationMs: number,
): { offsetMs: number; durationMs: number }[] {
  const weights = candidates.map(({ token, pronunciation }, index) => ({
    spoken: index === omitted ? 0 : 1 + pronunciation.symbols.length,
    pause: index === omitted ? 0 : pauseAfter(token.trailingPunctuation),
  }));
  const leadMs = Math.min(300, durationMs * 0.03);
  const total = weights.reduce((sum, { spoken, pause }) => sum + spoken + pause, 0);
  const msPerUnit = (durationMs - leadMs) / total;
  let cursor = leadMs;
  return weights.map(({ spoken, pause }) => {
    const slot = { offsetMs: Math.floor(cursor), durationMs: Math.floor(spoken * msPerUnit) };
    cursor += (spoken + pause) * msPerUnit;
    return slot;
  });
}

function pickOmission(candidates: readonly Candidate[], random: Random): number {
  if (candidates.length < MIN_WORDS_FOR_OMISSION) return -1;
  const options = candidates.flatMap(({ token }, index) =>
    index > 5 && FUNCTION_WORD.test(token.word) && !token.trailingPunctuation ? [index] : [],
  );
  return options[Math.floor(random("omission") * options.length)] ?? -1;
}

const OPEN_DEMO_PARAGRAPH =
  "This morning I thought the weather would hold, so I walked along the hill and watched three ships leave the harbor through the cold mist.";

export function assessOpenDemo(accent: Accent, durationMs: number): SpeechAssessment {
  const base = assessDemo(OPEN_DEMO_PARAGRAPH, accent, durationMs);
  return {
    paragraph: OPEN_DEMO_PARAGRAPH,
    words: base.words,
    scores: { ...base.scores, completeness: null },
    tooLittleSpeech: null,
  };
}

export function assessDemo(
  paragraph: string,
  accent: Accent,
  durationMs: number,
): SpeechAssessment {
  const random = createRandom(`${accent}|${paragraph}`);
  const candidates = tokenizeParagraph(paragraph).map((token, index) =>
    toCandidate(token, index, accent, random),
  );
  const targets = assignTargets(candidates);
  const omitted = pickOmission(candidates, random);
  const schedule = scheduleWords(candidates, omitted, durationMs);

  const words = candidates.map((candidate, index): WordAssessment => {
    if (index === omitted) return omittedWord(index, candidate.token, accent);
    const target = targets[index] ?? "strong";
    const phonemes = scorePhonemes(candidate, target, index, accent, random);
    const accuracyScore = scoreWord(phonemes, target);
    return {
      index,
      ...candidate.token,
      mark: scoreToBand(accuracyScore),
      accuracyScore,
      offsetMs: schedule[index]?.offsetMs ?? 0,
      durationMs: schedule[index]?.durationMs ?? 0,
      ipa: candidate.pronunciation.ipa,
      phonemes,
      trapFamily: null,
      articulationNote: null,
    };
  });

  const scores = words.flatMap(({ accuracyScore }) => accuracyScore ?? []);
  return {
    words,
    scores: {
      accuracy: toScore(average(scores)),
      fluency: between(random("fluency"), 78, 90),
      completeness: toScore((scores.length / words.length) * 100),
      prosody: accent === "en-US" ? between(random("prosody"), 54, 74) : null,
    },
    tooLittleSpeech: null,
  };
}
