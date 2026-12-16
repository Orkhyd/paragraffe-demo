import { MIN_LEDGER_SAMPLES } from "../../shared/scoring";
import type { LedgerFamilyGroup, LedgerPhonemeRow, PhonemeExample } from "../../shared/types";

export function measuredScore(row: LedgerPhonemeRow): number | null {
  return row.sampleCount >= MIN_LEDGER_SAMPLES ? row.averageScore : null;
}

function rowRank(row: LedgerPhonemeRow): number {
  return measuredScore(row) ?? 1000 - row.sampleCount;
}

function familyRank({ averageScore, rows }: LedgerFamilyGroup): number {
  const isMeasured = rows.some((row) => measuredScore(row) !== null);
  return (averageScore ?? 100) + (isMeasured ? 0 : 1000);
}

export function orderFamilies(families: readonly LedgerFamilyGroup[]): LedgerFamilyGroup[] {
  return families
    .filter(({ rows }) => rows.length > 0)
    .map((group) => ({ ...group, rows: group.rows.toSorted((a, b) => rowRank(a) - rowRank(b)) }))
    .toSorted((a, b) => familyRank(a) - familyRank(b));
}

export function splitExample({ word, highlight }: PhonemeExample): [string, string, string] {
  const start = highlight === "" ? -1 : word.toLowerCase().indexOf(highlight.toLowerCase());
  if (start < 0) return [word, "", ""];
  const end = start + highlight.length;
  return [word.slice(0, start), word.slice(start, end), word.slice(end)];
}
