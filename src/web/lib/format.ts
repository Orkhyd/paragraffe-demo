import type { LedgerResponse } from "../../shared/types";

const NUMBER = new Intl.NumberFormat("en-US");

type PracticeTotals = Pick<
  LedgerResponse,
  "streakDays" | "totalReadings" | "totalWords" | "firstReadingDate"
>;

export function formatClock(milliseconds: number): string {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${NUMBER.format(count)} ${count === 1 ? singular : plural}`;
}

export function formatDate(value: string, now = new Date()): string {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
}

export function summarizePractice(totals: PracticeTotals, now = new Date()): string {
  const streak = totals.streakDays > 1 ? `${NUMBER.format(totals.streakDays)} days in a row. ` : "";
  const since = totals.firstReadingDate ? ` since ${formatDate(totals.firstReadingDate, now)}` : "";
  const readings = pluralize(totals.totalReadings, "reading");
  return `${streak}${readings} and ${pluralize(totals.totalWords, "word")}${since}.`;
}
