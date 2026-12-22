import type { ReadingResult, TrapFamilyId, WordAssessment } from "../../shared/types";

const NUMBERS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

const FAMILY_PHRASES: Readonly<Record<TrapFamilyId, string>> = {
  th: "the TH sounds",
  h: "the H at the start of words",
  "i-vowel": "short and long I",
  stress: "word stress",
  ed: "the -ED endings",
  r: "the English R",
  "dark-l": "the dark L",
};

const MIN_SHARED = 2;

function spellNumber(count: number): string {
  return NUMBERS[count] ?? String(count);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function joinParts(parts: readonly string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function mainFamily(words: readonly WordAssessment[]): TrapFamilyId | null {
  const counts = new Map<TrapFamilyId, number>();
  for (const { trapFamily } of words) {
    if (trapFamily) counts.set(trapFamily, (counts.get(trapFamily) ?? 0) + 1);
  }
  const [top] = [...counts].toSorted(([, left], [, right]) => right - left);
  if (!top) return null;
  const [family, count] = top;
  return count >= MIN_SHARED && count * 2 >= words.length ? family : null;
}

export function summarizeReading({ words }: Pick<ReadingResult, "words">): string {
  const toWorkOn = words.filter(({ mark }) => mark === "missed" || mark === "work");
  const omitted = words.filter(({ mark }) => mark === "omitted").length;
  const added = words.filter(({ mark }) => mark === "added").length;
  const parts = [
    toWorkOn.length > 0 &&
      `${spellNumber(toWorkOn.length)} ${toWorkOn.length === 1 ? "word" : "words"} to work on`,
    omitted > 0 && `${spellNumber(omitted)} omitted`,
    added > 0 && `${spellNumber(added)} added`,
  ].filter((part) => part !== false);
  if (parts.length === 0) return "Every word was clear.";
  const opening = toWorkOn.length === 0 ? "Every word you said was clear: " : "";
  const sentence = `${opening}${joinParts(parts)}.`;
  const family = mainFamily(toWorkOn);
  return capitalize(family ? `${sentence} Mostly ${FAMILY_PHRASES[family]}.` : sentence);
}
