import { coachWords } from "../src/server/coaching/rulebook";
import type { ReadingQueries } from "../src/server/db/database";
import { findDrill } from "../src/server/drills/catalog";
import { extractSamples } from "../src/server/ledger/sounds";
import { average, toScore } from "../src/server/speech/assessment";
import { assessDemo } from "../src/server/speech/demo";
import { stressedVowelIndex } from "../src/server/speech/phonology";
import { STRONG_THRESHOLD, scoreToBand } from "../src/shared/scoring";
import type { Accent, PhonemeAssessment, ReadingResult, WordAssessment } from "../src/shared/types";

const MINUTE_MS = 60_000;
const MS_PER_WORD = 430;
const LOWEST_CLEAR_SCORE = 84;
const HABIT_PENALTIES: Readonly<Record<string, number>> = {
  θ: 12,
  ð: 14,
  h: 9,
  ɪ: 10,
  iː: 5,
  ɹ: 8,
  ɫ: 13,
};

type Slip = [sound: string, score: number, heard?: string];

interface SampleReading {
  drillId: string;
  accent: Accent;
  daysAgo: number;
  time: [hour: number, minute: number];
  editorNote?: string;
  slips: Readonly<Record<string, Slip>>;
}

const SAMPLE_READINGS: readonly SampleReading[] = [
  {
    drillId: "what-the-gardener-finished",
    accent: "en-US",
    daysAgo: 5,
    time: [18, 42],
    slips: {
      walked: ["ed", 41],
      stopped: ["ed", 46],
      looked: ["ed", 58],
      planted: ["ed", 63],
      soaked: ["ed", 52],
      washed: ["ed", 66],
      path: ["θ", 38, "s"],
      hedge: ["h", 44],
      trimmed: ["ed", 61],
      nothing: ["θ", 47, "s"],
      crowded: ["ed", 68],
    },
  },
  {
    drillId: "road-to-the-river",
    accent: "en-US",
    daysAgo: 4,
    time: [8, 14],
    slips: {
      rain: ["ɹ", 45],
      narrow: ["ɹ", 57],
      river: ["ɹ", 52],
      reading: ["ɹ", 62],
      three: ["θ", 42, "s"],
      raised: ["ɹ", 66],
      their: ["ð", 49, "z"],
      heads: ["h", 51],
      hurry: ["h", 56],
      return: ["ɹ", 64],
    },
  },
  {
    drillId: "still-cold-world",
    accent: "en-US",
    daysAgo: 4,
    time: [19, 5],
    slips: {
      still: ["ɫ", 48],
      whole: ["h", 46],
      world: ["ɫ", 43],
      pulled: ["ɫ", 59],
      wool: ["ɫ", 63],
      hill: ["ɫ", 57],
      smell: ["ɫ", 66],
      field: ["ɫ", 61],
    },
  },
  {
    drillId: "sheep-on-the-evening-ship",
    accent: "en-US",
    daysAgo: 3,
    time: [12, 31],
    slips: {
      each: ["iː", 61, "ɪ"],
      six: ["ɪ", 52, "iː"],
      hundred: ["h", 55],
      ship: ["ɪ", 39, "iː"],
      fit: ["ɪ", 45, "iː"],
      lifted: ["ɪ", 64],
      slip: ["ɪ", 48, "iː"],
      steel: ["iː", 66],
      children: ["ɪ", 62],
    },
  },
  {
    drillId: "half-past-eight",
    accent: "en-GB",
    daysAgo: 2,
    time: [18, 20],
    slips: {
      helen: ["h", 43],
      hated: ["h", 54],
      husband: ["h", 49],
      hat: ["h", 57],
      heavy: ["h", 61],
      hush: ["h", 60],
      asked: ["ed", 57],
      hungry: ["h", 64],
      hidden: ["h", 52],
    },
  },
  {
    drillId: "photographers-hotel",
    accent: "en-US",
    daysAgo: 1,
    time: [8, 6],
    slips: {
      photographer: ["ˈ", 44],
      january: ["ˈ", 63],
      comfortable: ["ˈ", 55],
      original: ["ɪ", 66],
      politician: ["ɪ", 58, "iː"],
      developed: ["ˈ", 47],
      photography: ["ˈ", 52],
      cathedral: ["θ", 54, "t"],
    },
  },
  {
    drillId: "thirty-three-things",
    accent: "en-US",
    daysAgo: 1,
    time: [19, 33],
    slips: {
      "thirty-three": ["θ", 49, "s"],
      thimble: ["θ", 56, "s"],
      thick: ["θ", 61],
      leather: ["ð", 53, "z"],
      thermometer: ["θ", 46, "s"],
      neither: ["ð", 58],
      youth: ["θ", 62],
      asked: ["ed", 64],
      worth: ["θ", 51, "s"],
    },
  },
  {
    drillId: "house-on-the-hill",
    accent: "en-US",
    daysAgo: 0,
    time: [0, 0],
    editorNote:
      "Your tongue stays behind your teeth for most of the th sounds, so thought leans towards sought and northern takes on a z. Rest the tip between your teeth and keep the air moving into the next word, above all in through the cold months. House and hill need the same patience: breathe out first, then let the voice begin.",
    slips: {
      thought: ["θ", 34, "s"],
      house: ["h", 58],
      hill: ["h", 63],
      northern: ["ð", 41, "z"],
      brothers: ["ð", 62],
      through: ["θ", 47, "s"],
    },
  },
];

export const SAMPLE_READING_COUNT = SAMPLE_READINGS.length;
export const LANDING_READING_ID = toId("house-on-the-hill");

function toId(drillId: string): string {
  return `sample-${drillId}`;
}

function slipIndex({ word, ipa, phonemes }: WordAssessment, sound: string): number {
  const symbols = phonemes.map(({ symbol }) => symbol);
  const index =
    sound === "ed"
      ? symbols.length - 1
      : sound === "ˈ"
        ? (stressedVowelIndex(ipa, symbols) ?? -1)
        : symbols.indexOf(sound);
  if (index < 0) throw new Error(`No ${sound} in ${word} /${ipa}/`);
  return index;
}

function clearPhoneme({ symbol, score, trapFamily }: PhonemeAssessment): PhonemeAssessment {
  const clear = score < STRONG_THRESHOLD ? LOWEST_CLEAR_SCORE + (score % 10) : score;
  return { symbol, score: clear - (HABIT_PENALTIES[symbol] ?? 0), heard: null, trapFamily };
}

function applySlip(word: WordAssessment, slip: Slip | undefined): WordAssessment {
  if (word.accuracyScore === null) return word;
  const phonemes = word.phonemes.map(clearPhoneme);
  if (slip) {
    const [sound, score, heard = null] = slip;
    const index = slipIndex(word, sound);
    const phoneme = phonemes[index];
    if (phoneme) phonemes[index] = { ...phoneme, score, heard };
  }
  const scores = phonemes.map(({ score }) => score);
  const mean = average(scores);
  const accuracyScore = toScore(
    slip ? Math.min(...scores) * 0.7 + mean * 0.3 : Math.max(STRONG_THRESHOLD, mean),
  );
  return { ...word, phonemes, accuracyScore, mark: scoreToBand(accuracyScore) };
}

function dateOf({ daysAgo, time: [hour, minute] }: SampleReading, now: Date): Date {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (daysAgo === 0) {
    return new Date(Math.max(midnight.getTime(), now.getTime() - 12 * MINUTE_MS));
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute);
}

function toReading(sample: SampleReading, now: Date): { result: ReadingResult; wordCount: number } {
  const drill = findDrill(sample.drillId);
  if (!drill) throw new Error(`Unknown drill: ${sample.drillId}`);
  const durationMs = drill.wordCount * MS_PER_WORD;
  const assessment = assessDemo(drill.paragraph, sample.accent, durationMs);
  const words = coachWords(
    assessment.words.map((word) => applySlip(word, sample.slips[word.word.toLowerCase()])),
  );
  const accuracy = toScore(average(words.flatMap(({ accuracyScore }) => accuracyScore ?? [])));
  return {
    wordCount: drill.wordCount,
    result: {
      id: toId(drill.id),
      createdAt: dateOf(sample, now).toISOString(),
      mode: "scripted",
      drillId: drill.id,
      title: drill.title,
      paragraph: drill.paragraph,
      accent: sample.accent,
      engine: "demo",
      isDemo: true,
      durationMs,
      scores: { ...assessment.scores, accuracy },
      words,
      editorNote: sample.editorNote ?? null,
      audioUrl: null,
      tooLittleSpeech: null,
    },
  };
}

export function seedReadings(queries: ReadingQueries, now: Date) {
  for (const sample of SAMPLE_READINGS) {
    const reading = toReading(sample, now);
    queries.insert({ ...reading, samples: extractSamples(reading.result.words) });
  }
}
