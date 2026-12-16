import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Accent } from "../../shared/types";
import {
  areSameSound,
  assemble,
  canonicalSymbol,
  isVowel,
  type Pronunciation,
  type Segment,
} from "./phonology";
import { spellToSegments } from "./spelling";

const VOICELESS = new Set(["p", "k", "f", "s", "ʃ", "tʃ", "θ"]);
const SIBILANTS = new Set(["s", "z", "ʃ", "ʒ", "tʃ", "dʒ"]);

const US_OVERRIDES: Readonly<Record<string, string>> = {
  a: "ə",
  an: "ə n",
  and: "æ n d",
  the: "ð ə",
  was: "w ˈʌ z",
  of: "ə v",
  wind: "w ˈɪ n d",
  winds: "w ˈɪ n d z",
  close: "k l ˈoʊ z",
  thirty: "θ ˈɝ t iː",
  umbrella: "ʌ m b ɹ ˈɛ l ə",
  outside: "aʊ t s ˈaɪ d",
  wednesday: "w ˈɛ n z d eɪ",
  minute: "m ˈɪ n ɪ t",
  political: "p ə l ˈɪ t ɪ k ə l",
  comfortable: "k ˈʌ m f t ə b ə l",
  for: "f ˈɔː ɹ",
  every: "ˈɛ v ɹ iː",
  everyone: "ˈɛ v ɹ iː w ʌ n",
  everything: "ˈɛ v ɹ iː θ ɪ ŋ",
  evening: "ˈiː v n ɪ ŋ",
  several: "s ˈɛ v ɹ ə l",
};

const GB_OVERRIDES: Readonly<Record<string, string>> = {
  advertisement: "ə d v ˈɜː t ɪ s m ə n t",
  australia: "ɒ s t ɹ ˈeɪ l i ə",
  ballet: "b ˈæ l eɪ",
  because: "b ɪ k ˈɒ z",
  been: "b ˈiː n",
  clerk: "k l ˈɑː k",
  either: "ˈaɪ ð ə",
  from: "f ɹ ˈɒ m",
  garage: "ɡ ˈæ ɹ ɑː ʒ",
  herb: "h ˈɜː b",
  laboratory: "l ə b ˈɒ ɹ ə t ɹ i",
  leisure: "l ˈɛ ʒ ə",
  library: "l ˈaɪ b ɹ ə ɹ i",
  lieutenant: "l ɛ f t ˈɛ n ə n t",
  neither: "n ˈaɪ ð ə",
  privacy: "p ɹ ˈɪ v ə s i",
  process: "p ɹ ˈəʊ s ɛ s",
  progress: "p ɹ ˈəʊ ɡ ɹ ɛ s",
  schedule: "ʃ ˈɛ d j uː l",
  secretary: "s ˈɛ k ɹ ə t ɹ i",
  tomato: "t ə m ˈɑː t əʊ",
  vase: "v ˈɑː z",
  vitamin: "v ˈɪ t ə m ɪ n",
  was: "w ˈɒ z",
  what: "w ˈɒ t",
  zebra: "z ˈɛ b ɹ ə",
};

const BATH_WORD =
  /^(?:advance|advantage|after\w*|answer|ask|aunt|banana|bath|blast|branch|brass|calf|can't|cast|castle|chance|chant|clasp|class\w*|command|contrast|dance|demand|disaster|draft|drama|example|fast|fasten|ghastly|glance|glass|graft|grant|graph|grasp|grass|half|laugh|laughter|last|mask|mast|master|nasty|pass|past|pastor|path|photograph|paragraph|plant|plaster|rasp|raft|rather|sample|shan't|shaft|slant|staff|task|vast)(?:s|es|d|ed|r|er|ers|st|est|ing|ly)?$/;

const SHORT_O_BEFORE_R =
  /^(?:foreign|forest|orange|moral|horr|origin|corr|historic|authority|majority|minority|priority|quarr|warr)/;

const BRITISH_SPELLINGS: readonly (readonly [RegExp, string])[] = [
  [/our/, "or"],
  [/ise(d|s|r)?$/, "ize$1"],
  [/ising$/, "izing"],
  [/isation/, "ization"],
  [/yse(d|s)?$/, "yze$1"],
  [/tre(s|d)?$/, "ter$1"],
  [/ogue(s)?$/, "og$1"],
  [/ll(ed|ing|er)$/, "l$1"],
  [/ence(s)?$/, "ense$1"],
  [/grey/, "gray"],
];

const cache = new Map<string, Pronunciation>();
let dictionary: Map<string, string> | null = null;

function loadDictionary(): Map<string, string> {
  if (dictionary) return dictionary;
  const source = readFileSync(join(import.meta.dir, "data/cmudict-common.txt"), "utf8");
  dictionary = new Map(
    source
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf(" ");
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
  return dictionary;
}

export function normalizeSpelling(word: string): string {
  return word
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll("‘", "'")
    .replace(/[^a-z']/g, "")
    .replace(/^'+|'+$/g, "");
}

function parseTranscription(transcription: string): Segment[] {
  return transcription.split(" ").map((token) => ({
    symbol: token.replace("ˈ", ""),
    primary: token.startsWith("ˈ"),
  }));
}

function refineSegment(
  segments: readonly Segment[],
  segment: Segment,
  index: number,
): Segment | Segment[] {
  const next = segments[index + 1];
  if (segment.symbol === "ɚ" && next?.primary) {
    return [
      { symbol: "ə", primary: false },
      { symbol: "ɹ", primary: false },
    ];
  }
  if (segment.symbol === "iː" && next?.symbol === "ɹ") return { ...segment, symbol: "ɪ" };
  const isPluralVowel =
    segment.symbol === "ə" &&
    next?.symbol === "z" &&
    index === segments.length - 2 &&
    SIBILANTS.has(segments[index - 1]?.symbol ?? "");
  return isPluralVowel ? { ...segment, symbol: "ɪ" } : segment;
}

function parseDictionaryEntry(entry: string): Segment[] {
  const segments = entry.split(" ").map((phone) => {
    const name = phone.replace(/\d/, "");
    const isUnstressed = phone.endsWith("0");
    if (name === "AH" && isUnstressed) return { symbol: "ə", primary: false };
    if (name === "ER" && isUnstressed) return { symbol: "ɚ", primary: false };
    return { symbol: canonicalSymbol(name), primary: phone.endsWith("1") };
  });
  return segments.flatMap((segment, index) => refineSegment(segments, segment, index));
}

function lookUp(word: string): Segment[] | null {
  const override = US_OVERRIDES[word];
  if (override) return parseTranscription(override);
  const entries = loadDictionary();
  const direct = entries.get(word);
  if (direct) return parseDictionaryEntry(direct);
  for (const [pattern, replacement] of BRITISH_SPELLINGS) {
    const entry = pattern.test(word) && entries.get(word.replace(pattern, replacement));
    if (entry) return parseDictionaryEntry(entry);
  }
  return null;
}

function unstressed(...symbols: string[]): Segment[] {
  return symbols.map((symbol) => ({ symbol, primary: false }));
}

function pluralEnding(stem: readonly Segment[]): Segment[] {
  const last = stem.at(-1)?.symbol ?? "";
  if (SIBILANTS.has(last)) return unstressed("ɪ", "z");
  return unstressed(VOICELESS.has(last) || last === "t" ? "s" : "z");
}

function appendPast(stem: readonly Segment[]): Segment[] {
  const last = stem.at(-1)?.symbol ?? "";
  if (last === "t" || last === "d") return unstressed("ɪ", "d");
  return unstressed(VOICELESS.has(last) ? "t" : "d");
}

const SUFFIXES: readonly (readonly [RegExp, (stem: readonly Segment[]) => Segment[]])[] = [
  [/(?:'s|s'|s)$/, pluralEnding],
  [/es$/, pluralEnding],
  [/ed$/, appendPast],
  [/ing$/, () => unstressed("ɪ", "ŋ")],
  [/er$/, () => unstressed("ɚ")],
  [/est$/, () => unstressed("ɪ", "s", "t")],
  [/ly$/, () => unstressed("l", "iː")],
  [/ness$/, () => unstressed("n", "ə", "s")],
  [/less$/, () => unstressed("l", "ə", "s")],
  [/ful$/, () => unstressed("f", "ə", "l")],
];

function stemCandidates(word: string, suffix: RegExp): string[] {
  if (!suffix.test(word)) return [];
  const bare = word.replace(suffix, "");
  if (bare.length < 2) return [];
  return [
    bare,
    `${bare}e`,
    ...(/([a-z])\1$/.test(bare) ? [bare.slice(0, -1)] : []),
    ...(bare.endsWith("i") ? [`${bare.slice(0, -1)}y`] : []),
  ];
}

function deriveFromStem(word: string): Segment[] | null {
  for (const [suffix, ending] of SUFFIXES) {
    for (const candidate of stemCandidates(word, suffix)) {
      const stem = lookUp(candidate);
      if (stem) return [...stem, ...ending(stem)];
    }
  }
  for (let split = word.length - 3; split >= 3; split--) {
    const left = lookUp(word.slice(0, split));
    const right = left && lookUp(word.slice(split));
    if (left && right) return [...left, ...unstressed(...right.map(({ symbol }) => symbol))];
  }
  return null;
}

function britishVowelBeforeR(word: string, symbol: string, isLinking: boolean): string {
  if (!isLinking) {
    if (symbol === "æ") return "ɑː";
    const centring: Record<string, string> = {
      ɛ: "eə",
      ɪ: "ɪə",
      iː: "ɪə",
      ʊ: "ʊə",
      uː: "ʊə",
      aɪ: "aɪə",
      aʊ: "aʊə",
    };
    return centring[symbol] ?? symbol;
  }
  if (symbol === "ɛ") {
    if (/arr|arac|arit|arat|para(?!de)|paris/.test(word)) return "æ";
    return /air|ear|ar[aeiouy]/.test(word) ? "eə" : "ɛ";
  }
  if (symbol === "ɪ" || symbol === "iː") return /ir|yr/.test(word) ? "ɪ" : "ɪə";
  if (symbol === "ɔː") return SHORT_O_BEFORE_R.test(word) ? "ɒ" : "ɔː";
  if (symbol === "ɑː") return /o/.test(word) ? "ɒ" : "ɑː";
  return symbol === "ʊ" || symbol === "uː" ? "ʊə" : symbol;
}

function canBeBroad(word: string, primary: boolean): boolean {
  return BATH_WORD.test(word) && (primary || /^after|graph/.test(word));
}

function britishVowel(word: string, { symbol, primary }: Segment): string {
  if (symbol === "oʊ") return "əʊ";
  if (symbol === "æ") return canBeBroad(word, primary) ? "ɑː" : "æ";
  if (symbol === "ɑː") return /o|wa|wha|qua/.test(word) ? "ɒ" : "ɑː";
  if (symbol === "ɔː") return /au|aw|al|ough|oad|water/.test(word) ? "ɔː" : "ɒ";
  return symbol;
}

function toBritish(word: string, segments: readonly Segment[]): Segment[] {
  const override = GB_OVERRIDES[word];
  if (override) return parseTranscription(override);

  const result: Segment[] = [];
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    if (!segment) continue;
    const { symbol, primary } = segment;
    const next = segments[index + 1]?.symbol;
    const isBeforeVowel = next !== undefined && isVowel(next);

    if (symbol === "ɝ") {
      const isShort = isBeforeVowel && /urr|orr|our|oro/.test(word);
      result.push({ symbol: isShort ? "ʌ" : "ɜː", primary });
      if (isBeforeVowel) result.push({ symbol: "ɹ", primary: false });
    } else if (symbol === "ɚ") {
      result.push({ symbol: "ə", primary });
      if (isBeforeVowel) result.push({ symbol: "ɹ", primary: false });
    } else if (isVowel(symbol) && next === "ɹ") {
      const following = segments[index + 2]?.symbol;
      const isLinking = following !== undefined && isVowel(following);
      result.push({ symbol: britishVowelBeforeR(word, symbol, isLinking), primary });
      if (!isLinking) index++;
    } else {
      const previous = result.at(-1)?.symbol ?? "";
      if (symbol === "uː" && /^[tdn]$/.test(previous) && /[tdn](?:ew|u|eu)/.test(word)) {
        result.push({ symbol: "j", primary: false });
      }
      result.push({ symbol: britishVowel(word, segment), primary });
    }
  }
  return result;
}

export interface PastEnding {
  symbol: "t" | "d" | "ɪd";
  phonemeCount: 1 | 2;
}

const NOT_PAST = /eed$/;
const PAST_IN_EED = /(?:agreed|freed|decreed|guaranteed|refereed)$/;

function matchPastEnding(word: string, segments: readonly Segment[]): PastEnding | null {
  if (!word.endsWith("ed") || (NOT_PAST.test(word) && !PAST_IN_EED.test(word))) return null;
  for (const candidate of stemCandidates(word, /ed$/)) {
    const stem = lookUp(candidate);
    const stemLast = stem?.at(-1)?.symbol;
    if (!stem || !stemLast) continue;
    const ending = segments.slice(stem.length).map(({ symbol }) => symbol);
    const aligned = segments[stem.length - 1]?.symbol ?? "";
    const isVoicingPair = stemLast === "s" && aligned === "z";
    if (!isVoicingPair && !areSameSound(stemLast, aligned)) continue;
    if (ending.length === 1 && (ending[0] === "t" || ending[0] === "d")) {
      return { symbol: ending[0], phonemeCount: 1 };
    }
    const isSyllabic = ending.length === 2 && ending[1] === "d" && /^[ɪə]$/.test(ending[0] ?? "");
    if (isSyllabic && /^[td]$/.test(stemLast)) return { symbol: "ɪd", phonemeCount: 2 };
  }
  return null;
}

function transcribe(word: string): Segment[] {
  return lookUp(word) ?? deriveFromStem(word) ?? spellToSegments(word);
}

export function pastEndingOf(word: string): PastEnding | null {
  const spelling = normalizeSpelling(word);
  return spelling.endsWith("ed") ? matchPastEnding(spelling, transcribe(spelling)) : null;
}

export function isKnownWord(word: string): boolean {
  return lookUp(normalizeSpelling(word)) !== null;
}

export function pronounce(word: string, accent: Accent): Pronunciation {
  const spelling = normalizeSpelling(word);
  const cacheKey = `${accent}:${spelling}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const segments = transcribe(spelling);
  if (matchPastEnding(spelling, segments)?.phonemeCount === 2) {
    segments[segments.length - 2] = { symbol: "ɪ", primary: false };
  }
  const pronunciation = assemble(accent === "en-GB" ? toBritish(spelling, segments) : segments);
  cache.set(cacheKey, pronunciation);
  return pronunciation;
}
