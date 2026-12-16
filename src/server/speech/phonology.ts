import { normalizeIpa } from "../../shared/scoring";

export interface Segment {
  symbol: string;
  primary: boolean;
}

export interface Pronunciation {
  symbols: string[];
  ipa: string;
}

const PHONE_NAMES: Readonly<Record<string, string>> = {
  aa: "ɑː",
  ae: "æ",
  ah: "ʌ",
  ao: "ɔː",
  aw: "aʊ",
  ax: "ə",
  axr: "ɚ",
  ay: "aɪ",
  b: "b",
  ch: "tʃ",
  d: "d",
  dh: "ð",
  dx: "ɾ",
  eh: "ɛ",
  er: "ɝ",
  ey: "eɪ",
  f: "f",
  g: "ɡ",
  h: "h",
  hh: "h",
  ih: "ɪ",
  iy: "iː",
  jh: "dʒ",
  k: "k",
  l: "l",
  m: "m",
  n: "n",
  ng: "ŋ",
  ow: "oʊ",
  oy: "ɔɪ",
  p: "p",
  r: "ɹ",
  s: "s",
  sh: "ʃ",
  t: "t",
  th: "θ",
  uh: "ʊ",
  uw: "uː",
  v: "v",
  w: "w",
  y: "j",
  z: "z",
  zh: "ʒ",
};

const IPA_ALIASES: Readonly<Record<string, string>> = {
  i: "iː",
  u: "uː",
  ɑ: "ɑː",
  ɔ: "ɔː",
  ɜ: "ɜː",
  ju: "juː",
  ɫ: "l",
  ʧ: "tʃ",
  ʤ: "dʒ",
};

const CLUSTER_ONSETS = new Set(
  (
    "pɹ bɹ tɹ dɹ kɹ ɡɹ fɹ θɹ ʃɹ pl bl kl ɡl fl sl sp st sk sm sn sw tw dw kw ɡw θw " +
    "pj bj tj dj kj fj vj mj nj hj spɹ stɹ skɹ spl skw stj skj spj"
  ).split(" "),
);

export function isVowel(symbol: string): boolean {
  return /^[ɑæʌɒɔəɚɝɜɪʊɛeaoiuj]/.test(symbol) && symbol !== "j";
}

export function syllableCount(symbols: readonly string[]): number {
  return symbols.filter(isVowel).length;
}

export function canonicalSymbol(raw: string): string {
  const cleaned = raw.replace(/[ˈˌ0-9/[\]\s]/g, "");
  const named = PHONE_NAMES[cleaned.toLowerCase()];
  if (named) return named;
  const ipa = normalizeIpa(cleaned);
  return IPA_ALIASES[ipa] ?? ipa;
}

export function areSameSound(left: string, right: string): boolean {
  const reduce = (symbol: string) => canonicalSymbol(symbol).replace("ː", "").replace("ɚ", "ɝ");
  return reduce(left) === reduce(right);
}

function onsetStart(segments: readonly Segment[], nucleus: number): number {
  const isOnset = (from: number) => {
    const symbols = segments.slice(from, nucleus).map(({ symbol }) => symbol);
    if (symbols.some(isVowel)) return false;
    if (from === 0 || symbols.length === 0) return true;
    return symbols.length === 1 ? symbols[0] !== "ŋ" : CLUSTER_ONSETS.has(symbols.join(""));
  };
  let start = nucleus;
  for (let from = nucleus - 1; from >= 0 && !isVowel(segments[from]?.symbol ?? ""); from--) {
    if (isOnset(from)) start = from;
  }
  return start;
}

export function assemble(segments: readonly Segment[]): Pronunciation {
  const isPolysyllabic = syllableCount(segments.map(({ symbol }) => symbol)) > 1;
  const marked = segments.findIndex(({ primary }) => primary);
  const nucleus = marked >= 0 ? marked : segments.findIndex(({ symbol }) => isVowel(symbol));
  const symbols = segments.map(({ symbol }, index) => {
    const next = segments[index + 1]?.symbol;
    if (symbol === "l") return next && (isVowel(next) || next === "j") ? "l" : "ɫ";
    if (!isPolysyllabic || index === nucleus) return symbol;
    if (symbol === "iː") return "i";
    return symbol === "ɝ" ? "ɚ" : symbol;
  });
  if (!isPolysyllabic) return { symbols, ipa: symbols.join("") };
  const start = onsetStart(segments, nucleus);
  return { symbols, ipa: `${symbols.slice(0, start).join("")}ˈ${symbols.slice(start).join("")}` };
}

export function joinPronunciations(parts: readonly Pronunciation[]): Pronunciation {
  return {
    symbols: parts.flatMap(({ symbols }) => symbols),
    ipa: parts.map(({ ipa }) => ipa).join(""),
  };
}

export function stressedVowelIndex(ipa: string, symbols: readonly string[]): number | null {
  if (syllableCount(symbols) < 2) return null;
  const stressAt = ipa.indexOf("ˈ");
  if (stressAt < 0) return null;
  let offset = 0;
  for (const [index, symbol] of symbols.entries()) {
    if (offset >= stressAt && isVowel(symbol)) return index;
    offset += symbol.length;
  }
  return null;
}

export function stressedSyllable(ipa: string, symbols: readonly string[]): string | null {
  const vowel = stressedVowelIndex(ipa, symbols);
  if (vowel === null) return null;
  const stressAt = ipa.indexOf("ˈ");
  const nextVowel = symbols.findIndex((symbol, index) => index > vowel && isVowel(symbol));
  const lastIndex = nextVowel < 0 ? symbols.length : vowel + 1;
  return symbols.slice(0, lastIndex).join("").slice(stressAt);
}
