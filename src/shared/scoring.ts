import type { Accent, ScoreBand, TrapFamilyId, TrapFamilyMeta } from "./types";

export const MAX_PARAGRAPH_WORDS = 250;
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const AUDIO_TOO_LARGE_MESSAGE = "The recording is larger than 20 MB. Record a shorter one.";
export const MIN_LEDGER_SAMPLES = 5;
export const STRONG_THRESHOLD = 80;
export const WORK_THRESHOLD = 60;

export const TRAP_FAMILIES: readonly TrapFamilyMeta[] = [
  {
    id: "th",
    name: "TH sounds",
    description: "Dental fricatives /θ/ and /ð/, often replaced by s, z, t or d.",
  },
  {
    id: "h",
    name: "Initial H",
    description: "Aspirated /h/ at the start of words, often dropped or added by French speakers.",
  },
  {
    id: "i-vowel",
    name: "Short and long I",
    description: "Distinguishing lax /ɪ/ (ship) from tense /iː/ (sheep).",
  },
  {
    id: "stress",
    name: "Word stress",
    description: "Placing primary stress ˈ on the right syllable instead of the final one.",
  },
  {
    id: "ed",
    name: "-ED endings",
    description:
      "Choosing /t/, /d/ or /ɪd/ without adding an extra syllable after voiceless stops.",
  },
  {
    id: "r",
    name: "English R",
    description: "Approximant /ɹ/ curled behind the ridge, away from the French uvular /ʁ/.",
  },
  {
    id: "dark-l",
    name: "Dark L",
    description: "Velarised /ɫ/ at the end of syllables like still, world and cold.",
  },
] as const;

export function scoreToBand(score: number): ScoreBand {
  if (score >= STRONG_THRESHOLD) return "strong";
  if (score >= WORK_THRESHOLD) return "work";
  return "missed";
}

export function normalizeIpa(raw: string): string {
  return raw
    .replaceAll("g", "ɡ")
    .replaceAll(":", "ː")
    .replaceAll("'", "ˈ")
    .replaceAll("r", "ɹ")
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter((token) => /[A-Za-z0-9]/.test(token)).length;
}

export function formatSignedTrend(trend: number): string {
  const rounded = Math.round(trend);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return "0";
}

export function isAccent(value: unknown): value is Accent {
  return value === "en-US" || value === "en-GB";
}

export function getTrapFamilyMeta(id: TrapFamilyId): TrapFamilyMeta {
  const found = TRAP_FAMILIES.find((family) => family.id === id);
  if (!found) throw new Error(`Unknown trap family: ${id}`);
  return found;
}
