import { MIN_LEDGER_SAMPLES, TRAP_FAMILIES } from "../../shared/scoring";
import type { LedgerFamilyGroup, LedgerPhonemeRow, LedgerResponse } from "../../shared/types";
import type { ReadingQueries, SymbolTotals } from "../db/database";
import { average } from "../speech/assessment";
import { TRACKED_SOUNDS, type TrackedSound } from "./sounds";

const TREND_WINDOW = 10;
const RECENT_READINGS = 30;

export type LedgerSource = Pick<
  ReadingQueries,
  "latestScores" | "readingDates" | "recent" | "symbolTotals" | "totals"
>;

export function computeTrend(newestFirst: readonly number[]): number | null {
  if (newestFirst.length < TREND_WINDOW) return null;
  const size = Math.min(TREND_WINDOW, Math.floor(newestFirst.length / 2));
  const newest = average(newestFirst.slice(0, size));
  const previous = average(newestFirst.slice(size, size * 2));
  return Math.round(newest - previous) || 0;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function computeStreak(dates: readonly string[], now: Date): number {
  const practised = new Set(dates.map((date) => dayKey(new Date(date))));
  const isPractised = (daysAgo: number) =>
    practised.has(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo)));
  const start = isPractised(0) ? 0 : 1;
  let streak = 0;
  while (isPractised(start + streak)) streak++;
  return streak;
}

interface Scored {
  averageScore: number | null;
}

function weakestFirst(left: Scored, right: Scored): number {
  if (left.averageScore === null || right.averageScore === null) {
    return Number(left.averageScore === null) - Number(right.averageScore === null);
  }
  return left.averageScore - right.averageScore;
}

function toRow(
  sound: TrackedSound,
  totals: SymbolTotals | undefined,
  latestScores: readonly number[],
): LedgerPhonemeRow {
  const sampleCount = totals?.sampleCount ?? 0;
  const isScored = totals !== undefined && sampleCount >= MIN_LEDGER_SAMPLES;
  return {
    ...sound,
    sampleCount,
    averageScore: isScored ? Math.round(totals.averageScore) : null,
    trend: computeTrend(latestScores),
  };
}

export function buildLedger(store: LedgerSource, now: Date): LedgerResponse {
  const totals = store.symbolTotals();
  const rows = TRACKED_SOUNDS.map((sound) =>
    toRow(sound, totals.get(sound.key), store.latestScores(sound.key, TREND_WINDOW * 2)),
  );
  const families = TRAP_FAMILIES.map((family): LedgerFamilyGroup => {
    const familyRows = rows.filter((row) => row.trapFamily === family.id).sort(weakestFirst);
    const scores = familyRows.flatMap(({ averageScore }) => averageScore ?? []);
    return {
      family,
      averageScore: scores.length > 0 ? Math.round(average(scores)) : null,
      rows: familyRows,
    };
  }).sort(weakestFirst);

  const dates = store.readingDates();
  const { readings, words } = store.totals();
  return {
    streakDays: computeStreak(dates, now),
    totalReadings: readings,
    totalWords: words,
    firstReadingDate: dates[0] ?? null,
    families,
    recentReadings: store.recent(RECENT_READINGS),
  };
}
