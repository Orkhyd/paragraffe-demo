export type Accent = "en-US" | "en-GB";

export type EngineMode = "azure" | "demo";

export type ReadingMode = "scripted" | "open";

export type ScoreBand = "strong" | "work" | "missed";

export type WordMark = "strong" | "work" | "missed" | "omitted" | "added";

export type TrapFamilyId = "th" | "h" | "i-vowel" | "stress" | "ed" | "r" | "dark-l";

export interface PhonemeAssessment {
  symbol: string;
  score: number;
  heard: string | null;
  trapFamily: TrapFamilyId | null;
}

export interface WordAssessment {
  index: number;
  word: string;
  leadingPunctuation: string;
  trailingPunctuation: string;
  mark: WordMark;
  accuracyScore: number | null;
  offsetMs: number | null;
  durationMs: number | null;
  ipa: string;
  phonemes: PhonemeAssessment[];
  trapFamily: TrapFamilyId | null;
  articulationNote: string | null;
}

export interface ReadingScores {
  accuracy: number;
  fluency: number;
  completeness: number | null;
  prosody: number | null;
}

export interface TooLittleSpeechInfo {
  heardWords: number;
  totalWords: number;
}

export interface ReadingResult {
  id: string;
  createdAt: string;
  mode: ReadingMode;
  drillId: string | null;
  title: string;
  paragraph: string;
  accent: Accent;
  engine: EngineMode;
  isDemo: boolean;
  durationMs: number;
  scores: ReadingScores;
  words: WordAssessment[];
  editorNote: string | null;
  audioUrl: string | null;
  tooLittleSpeech: TooLittleSpeechInfo | null;
}

export interface Drill {
  id: string;
  title: string;
  trapFamily: TrapFamilyId;
  targetSounds: string[];
  paragraph: string;
  wordCount: number;
}

export interface TrapFamilyMeta {
  id: TrapFamilyId;
  name: string;
  description: string;
}

export interface PhonemeExample {
  word: string;
  highlight: string;
}

export interface LedgerPhonemeRow {
  key: string;
  symbol: string;
  trapFamily: TrapFamilyId;
  examples: PhonemeExample[];
  averageScore: number | null;
  trend: number | null;
  sampleCount: number;
  recommendedDrillId: string;
}

export interface LedgerFamilyGroup {
  family: TrapFamilyMeta;
  averageScore: number | null;
  rows: LedgerPhonemeRow[];
}

export interface ReadingSummary {
  id: string;
  createdAt: string;
  title: string;
  accent: Accent;
  scores: ReadingScores;
  wordCount: number;
  missedCount: number;
  workCount: number;
}

export interface LedgerResponse {
  streakDays: number;
  totalReadings: number;
  totalWords: number;
  firstReadingDate: string | null;
  families: LedgerFamilyGroup[];
  recentReadings: ReadingSummary[];
}

export interface ConfigResponse {
  engine: EngineMode;
  azureConfigured: boolean;
  llmConfigured: boolean;
  astraConfigured: boolean;
  maxWords: number;
  defaultAccent: Accent;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
  retryable?: boolean;
}
