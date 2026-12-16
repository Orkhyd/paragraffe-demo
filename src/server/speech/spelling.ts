import { isVowel, type Segment } from "./phonology";

const RULES: readonly (readonly [RegExp, string])[] = [
  [/^[kgp]n/y, "n"],
  [/^wr/y, "ɹ"],
  [/^wh/y, "w"],
  [/^ps/y, "s"],
  [/^x/y, "z"],
  [/tch/y, "tʃ"],
  [/tion/y, "ʃ ə n"],
  [/sion/y, "ʒ ə n"],
  [/cious|tious/y, "ʃ ə s"],
  [/cial|tial/y, "ʃ ə l"],
  [/ture/y, "tʃ ɝ"],
  [/ous$/y, "ə s"],
  [/(?<=[^aeiou])le$/y, "ə l"],
  [/ight/y, "aɪ t"],
  [/augh|ough/y, "ɔː"],
  [/eigh/y, "eɪ"],
  [/ch/y, "tʃ"],
  [/sh/y, "ʃ"],
  [/ph/y, "f"],
  [/th/y, "θ"],
  [/gh/y, "ɡ"],
  [/ck/y, "k"],
  [/ng$/y, "ŋ"],
  [/nk/y, "ŋ k"],
  [/qu/y, "k w"],
  [/dge/y, "dʒ"],
  [/sch/y, "s k"],
  [/sc(?=[eiy])/y, "s"],
  [/ee|ea|ie|ei/y, "iː"],
  [/oo|ew|ue|ui/y, "uː"],
  [/ai|ay|ey/y, "eɪ"],
  [/oa|oe/y, "oʊ"],
  [/oi|oy/y, "ɔɪ"],
  [/ou|ow/y, "aʊ"],
  [/au|aw/y, "ɔː"],
  [/ar/y, "ɑː ɹ"],
  [/or/y, "ɔː ɹ"],
  [/er|ir|ur/y, "ɝ"],
  [/a(?=[^aeiouwxy]e$)/y, "eɪ"],
  [/e(?=[^aeiouwxy]e$)/y, "iː"],
  [/i(?=[^aeiouwxy]e$)/y, "aɪ"],
  [/o(?=[^aeiouwxy]e$)/y, "oʊ"],
  [/u(?=[^aeiouwxy]e$)/y, "uː"],
  [/(?<=[a-z])e$/y, ""],
  [/(?<=[a-z])y$/y, "iː"],
  [/([bdfgklmnprstz])(?=\1)/y, ""],
  [/c(?=[eiy])/y, "s"],
  [/g(?=[eiy])/y, "dʒ"],
  [/y(?=[aeiou])/y, "j"],
  [/a$/y, "ə"],
  [/o$/y, "oʊ"],
  [/i$/y, "iː"],
  [/x/y, "k s"],
  [/(?<=[aeiou])s(?=[aeiou])/y, "z"],
];

const LETTERS: Readonly<Record<string, string>> = {
  a: "æ",
  b: "b",
  c: "k",
  d: "d",
  e: "ɛ",
  f: "f",
  g: "ɡ",
  h: "h",
  i: "ɪ",
  j: "dʒ",
  k: "k",
  l: "l",
  m: "m",
  n: "n",
  o: "ɑː",
  p: "p",
  q: "k",
  r: "ɹ",
  s: "s",
  t: "t",
  u: "ʌ",
  v: "v",
  w: "w",
  y: "ɪ",
  z: "z",
};

function matchRule(word: string, position: number): { length: number; symbols: string } {
  for (const [pattern, symbols] of RULES) {
    pattern.lastIndex = position;
    const match = pattern.exec(word);
    if (match) return { length: match[0].length, symbols };
  }
  return { length: 1, symbols: LETTERS[word[position] ?? ""] ?? "" };
}

export function spellToSegments(word: string): Segment[] {
  const symbols: string[] = [];
  for (let position = 0; position < word.length; ) {
    const rule = matchRule(word, position);
    if (rule.symbols) symbols.push(...rule.symbols.split(" "));
    position += rule.length;
  }
  const vowels = symbols.flatMap((symbol, index) => (isVowel(symbol) ? [index] : []));
  const isSuffixStressed = /(?:tion|sion|ic|ity|cial|tial|cious|tious)$/.test(word);
  const fromEnd = word.endsWith("ity") ? 3 : 2;
  const stressed = isSuffixStressed ? (vowels.at(-fromEnd) ?? vowels[0]) : vowels[0];
  return symbols.map((symbol, index) => ({ symbol, primary: index === stressed }));
}
