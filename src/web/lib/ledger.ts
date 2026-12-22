import { formatSignedTrend, MIN_LEDGER_SAMPLES } from "../../shared/scoring";
import type { LedgerFamilyGroup, LedgerPhonemeRow, PhonemeExample } from "../../shared/types";
import { pluralize } from "./format";

export const STRESS_MARK = "ˈ";

export function measuredScore(row: LedgerPhonemeRow): number | null {
  return row.sampleCount >= MIN_LEDGER_SAMPLES ? row.averageScore : null;
}

function rowRank(row: LedgerPhonemeRow): number {
  return measuredScore(row) ?? 1000 - row.sampleCount;
}

export function orderSounds(families: readonly LedgerFamilyGroup[]): LedgerPhonemeRow[] {
  return families.flatMap(({ rows }) => rows).toSorted((a, b) => rowRank(a) - rowRank(b));
}

export function describeTrend({ trend }: Pick<LedgerPhonemeRow, "trend">): string {
  if (trend === null) return "";
  const change = formatSignedTrend(trend);
  return change === "0" ? "steady" : `${change} lately`;
}

export function describeRecord(row: LedgerPhonemeRow): string {
  const samples = pluralize(row.sampleCount, "sample");
  const score = measuredScore(row);
  if (score === null) return `${samples} so far, ${MIN_LEDGER_SAMPLES} needed for a score.`;
  const change = row.trend === null ? "" : ` ${formatSignedTrend(row.trend)} over the last ones.`;
  return `${Math.round(score)} out of 100 over ${samples}.${change}`;
}

export function splitExample({ word, highlight }: PhonemeExample): [string, string, string] {
  const start = highlight === "" ? -1 : word.toLowerCase().indexOf(highlight.toLowerCase());
  if (start < 0) return [word, "", ""];
  const end = start + highlight.length;
  return [word.slice(0, start), word.slice(start, end), word.slice(end)];
}
