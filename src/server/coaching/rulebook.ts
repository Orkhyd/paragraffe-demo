import { STRONG_THRESHOLD } from "../../shared/scoring";
import { PAST_ENDING_NOTES, SOUND_NOTES, weakestPhonemeIndex } from "../../shared/sounds";
import type { TrapFamilyId, WordAssessment } from "../../shared/types";
import { stressedSyllable } from "../speech/phonology";
import { isStressTrap, trapFamiliesFor } from "./traps";

const WHOLE_WORD_NOTE =
  "Say the word slowly, one sound at a time, and let your mouth finish each movement. Then say it at normal speed inside its phrase: no sound should disappear at the end.";

const OMITTED_NOTE =
  "This word was not heard. Read the phrase around it again without rushing, and give the word its own short beat. Tap the table once for each word to check that none is skipped.";

const ADDED_NOTE =
  "This word is not in the paragraph. Keep your eyes a few words ahead of your voice, and breathe at the punctuation instead of filling the pause.";

interface Coaching {
  trapFamily: TrapFamilyId | null;
  articulationNote: string | null;
}

function stressNote(ipa: string, symbols: readonly string[]): string {
  const syllable = stressedSyllable(ipa, symbols) ?? ipa;
  const target = `/${syllable.startsWith("ˈ") ? "" : "ˈ"}${syllable}/`;
  return `Make ${target} longer, louder and slightly higher, and let the other syllables shrink around it. Tap the table once as you say the word: the tap should fall on ${target}. French leans on the last syllable, English on this one.`;
}

function wholeWordCoaching(word: WordAssessment, symbols: readonly string[]): Coaching {
  return stressedSyllable(word.ipa, symbols)
    ? { trapFamily: "stress", articulationNote: stressNote(word.ipa, symbols) }
    : { trapFamily: null, articulationNote: WHOLE_WORD_NOTE };
}

function weakWordCoaching(word: WordAssessment): Coaching {
  const symbols = word.phonemes.map(({ symbol }) => symbol);
  const index = weakestPhonemeIndex(word.phonemes);
  const weakest = word.phonemes[index];
  if (!weakest || weakest.score >= STRONG_THRESHOLD) return wholeWordCoaching(word, symbols);
  if (isStressTrap(word.ipa, symbols, index)) {
    return { trapFamily: "stress", articulationNote: stressNote(word.ipa, symbols) };
  }
  const heard = weakest.heard ? `It came out close to /${weakest.heard}/. ` : "";
  if (weakest.trapFamily === "ed") {
    const isSyllabic = word.phonemes.at(-2)?.trapFamily === "ed";
    const ending = isSyllabic ? "ɪd" : symbols.at(-1) === "t" ? "t" : "d";
    return { trapFamily: "ed", articulationNote: heard + PAST_ENDING_NOTES[ending] };
  }
  return {
    trapFamily: weakest.trapFamily,
    articulationNote: heard + (SOUND_NOTES[weakest.symbol] ?? WHOLE_WORD_NOTE),
  };
}

function coachingFor(word: WordAssessment): Coaching {
  if (word.mark === "omitted") return { trapFamily: null, articulationNote: OMITTED_NOTE };
  if (word.mark === "added") return { trapFamily: null, articulationNote: ADDED_NOTE };
  if (word.mark === "strong") return { trapFamily: null, articulationNote: null };
  return weakWordCoaching(word);
}

export function coachWords(words: readonly WordAssessment[]): WordAssessment[] {
  return words.map((word) => {
    const families = trapFamiliesFor(
      word.word,
      word.phonemes.map(({ symbol }) => symbol),
    );
    const withTraps = {
      ...word,
      phonemes: word.phonemes.map((phoneme, index) => ({
        ...phoneme,
        trapFamily: families[index] ?? null,
      })),
    };
    return { ...withTraps, ...coachingFor(withTraps) };
  });
}
