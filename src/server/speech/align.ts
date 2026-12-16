import type { Accent } from "../../shared/types";
import { pronounce } from "./lexicon";
import { joinPronunciations, type Pronunciation } from "./phonology";

export interface ReferenceToken {
  word: string;
  leadingPunctuation: string;
  trailingPunctuation: string;
}

export interface SpokenWord {
  text: string;
  isInsertion: boolean;
}

export type AlignmentStep =
  | { kind: "matched"; token: number; spoken: number[] }
  | { kind: "omitted"; token: number }
  | { kind: "added"; spoken: number };

const UNITS =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

export function tokenizeParagraph(paragraph: string): ReferenceToken[] {
  const tokens: ReferenceToken[] = [];
  let pending = "";
  for (const chunk of paragraph.trim().split(/\s+/)) {
    if (!/[A-Za-z0-9]/.test(chunk)) {
      const previous = tokens.at(-1);
      if (previous) previous.trailingPunctuation += ` ${chunk}`;
      else pending += `${chunk} `;
      continue;
    }
    const leading = chunk.match(/^[^\p{L}\p{N}]*/u)?.[0] ?? "";
    const trailing = chunk.match(/[^\p{L}\p{N}]*$/u)?.[0] ?? "";
    tokens.push({
      word: chunk.slice(leading.length, chunk.length - trailing.length),
      leadingPunctuation: pending + leading,
      trailingPunctuation: trailing,
    });
    pending = "";
  }
  return tokens;
}

function cardinalWords(value: number): string[] {
  if (value < 20) return [UNITS[value] ?? ""];
  if (value < 100) {
    const tens = TENS[Math.floor(value / 10) - 2] ?? "";
    return value % 10 === 0 ? [tens] : [tens, UNITS[value % 10] ?? ""];
  }
  const [size, name] = value < 1000 ? [100, "hundred"] : [1000, "thousand"];
  const rest = value % size;
  return [
    ...cardinalWords(Math.floor(value / size)),
    name,
    ...(rest === 0 ? [] : cardinalWords(rest)),
  ];
}

function numberWords(digits: string): string[] {
  const value = Number(digits);
  if (digits.length > 6) return [...digits].flatMap((digit) => cardinalWords(Number(digit)));
  const isYear = digits.length === 4 && value >= 1100 && value < 2100 && value % 1000 >= 10;
  if (!isYear) return cardinalWords(value);
  const rest = value % 100;
  if (rest === 0) return [...cardinalWords(Math.floor(value / 100)), "hundred"];
  const decade = rest < 10 ? ["oh", ...cardinalWords(rest)] : cardinalWords(rest);
  return [...cardinalWords(Math.floor(value / 100)), ...decade];
}

export function spokenParts(word: string): string[] {
  return word
    .replace(/(?<=\d),(?=\d{3})/g, "")
    .split(/[^\p{L}\p{N}'’]+|(?<=\d)(?=\p{L})|(?<=\p{L})(?=\d)/u)
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .flatMap((part) => (/^\d+$/.test(part) ? numberWords(part) : [part]));
}

export function pronounceToken(word: string, accent: Accent): Pronunciation {
  return joinPronunciations(spokenParts(word).map((part) => pronounce(part, accent)));
}

function comparisonKey(part: string): string {
  return part
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

interface Part {
  key: string;
  owner: number;
}

function toParts(words: readonly string[]): Part[] {
  return words.flatMap((word, owner) =>
    spokenParts(word).map((part) => ({ key: comparisonKey(part), owner })),
  );
}

function matchParts(reference: readonly Part[], spoken: readonly Part[]): [Part, Part][] {
  const width = spoken.length + 1;
  const lengths = new Uint16Array((reference.length + 1) * width);
  const at = (row: number, column: number) => lengths[row * width + column] ?? 0;
  for (let row = reference.length - 1; row >= 0; row--) {
    for (let column = spoken.length - 1; column >= 0; column--) {
      lengths[row * width + column] =
        reference[row]?.key === spoken[column]?.key
          ? at(row + 1, column + 1) + 1
          : Math.max(at(row + 1, column), at(row, column + 1));
    }
  }
  const pairs: [Part, Part][] = [];
  let row = 0;
  let column = 0;
  while (row < reference.length && column < spoken.length) {
    const left = reference[row];
    const right = spoken[column];
    if (left && right && left.key === right.key) {
      pairs.push([left, right]);
      row++;
      column++;
    } else if (at(row + 1, column) >= at(row, column + 1)) {
      row++;
    } else {
      column++;
    }
  }
  return pairs;
}

export function alignWords(
  reference: readonly string[],
  spoken: readonly SpokenWord[],
): AlignmentStep[] {
  const spokenPartsList = toParts(spoken.map(({ text }) => text)).filter(
    ({ owner }) => !spoken[owner]?.isInsertion,
  );
  const spokenByToken = new Map<number, Set<number>>();
  const matchedSpoken = new Set<number>();
  for (const [left, right] of matchParts(toParts(reference), spokenPartsList)) {
    const owners = spokenByToken.get(left.owner) ?? new Set<number>();
    owners.add(right.owner);
    spokenByToken.set(left.owner, owners);
    matchedSpoken.add(right.owner);
  }

  const steps: AlignmentStep[] = [];
  let cursor = 0;
  const flushAdded = (end: number) => {
    for (; cursor < end; cursor++) {
      if (!matchedSpoken.has(cursor)) steps.push({ kind: "added", spoken: cursor });
    }
  };
  for (const token of reference.keys()) {
    const owners = [...(spokenByToken.get(token) ?? [])];
    const first = owners[0];
    if (first === undefined) {
      steps.push({ kind: "omitted", token });
      continue;
    }
    flushAdded(first);
    steps.push({ kind: "matched", token, spoken: owners });
  }
  flushAdded(spoken.length);
  return steps;
}
