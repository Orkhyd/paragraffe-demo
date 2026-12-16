import { STRONG_THRESHOLD } from "../../shared/scoring";
import type { TrapFamilyId, WordAssessment } from "../../shared/types";
import { stressedSyllable } from "../speech/phonology";
import { isStressTrap, trapFamiliesFor, weakestPhonemeIndex } from "./traps";

const GLIDE_NOTE =
  "Start on the first vowel and let your mouth glide to the second without stopping. Say it slowly in front of a mirror: your jaw or lips should move during the sound, while a French vowel stays still.";

const CENTRING_NOTE =
  "Start on the first vowel and let your tongue relax towards the middle of your mouth. Say the word slowly: the sound should fade into a short, neutral vowel, with no r at the end.";

const NASAL_NOTE =
  "Say the full vowel first, then close your mouth for the consonant and let the air pass through your nose. Pinch your nose during the vowel: the sound should not change, because an English vowel is not nasal here.";

const ASPIRATED_NOTE =
  "Close firmly, build up a little air, then release it with a small puff before the vowel. Hold a sheet of paper in front of your lips: it should move at the start of a stressed syllable.";

const VOICED_STOP_NOTE =
  "Close fully and start your voice before you release the sound. At the end of a word, hold the vowel before it a little longer: that length is what separates bad from bat.";

const SOUND_NOTES: Readonly<Record<string, string>> = {
  θ: "Rest the tip of your tongue lightly between your teeth and blow gently. Hold a hand in front of your mouth to feel a steady stream of air, not a sharp /s/.",
  ð: "Rest the tip of your tongue lightly between your teeth and let your voice buzz through the gap. Touch your throat: it should vibrate, and the air should keep flowing instead of stopping as it does for /d/.",
  h: "Open your mouth for the next vowel and breathe out before your voice starts. Hold a hand in front of your lips: you should feel a puff of warm air at the start of the word.",
  ɪ: "Relax your lips and let your tongue sit slightly lower and further back than for the French i. Say ship, then sheep: your lips should spread only for sheep.",
  iː: "Spread your lips, raise the front of your tongue close to the palate and hold the vowel. Say sheep, then ship: sheep should last clearly longer.",
  ɹ: "Draw the tip of your tongue up and back without touching anything, and round your lips slightly. Hold the sound: your throat should stay relaxed, with none of the friction of the French r.",
  ɝ: "Draw your tongue back and bunch it in the middle of your mouth, with the tip touching nothing. Hold the vowel: the r colour should be there from the start, and your throat should stay relaxed.",
  ɚ: "Keep this ending short and weak, with the tongue drawn back and touching nothing. Say the word and stop on the last sound: you should not feel any friction in your throat.",
  ɫ: "Put the tip of your tongue behind your top teeth and raise the back of your tongue towards the soft palate. Hold the sound: it should ring low, close to the vowel of book, not bright like a French l.",
  l: "Touch the ridge behind your top teeth with the tip of your tongue and let the air pass on both sides. Hold the sound before releasing it into the vowel: your voice should not stop.",
  æ: "Drop your jaw, spread your lips a little and push your tongue low and forward. Check with a finger: it should fit between your teeth, more open than for the French è.",
  ʌ: "Open your mouth halfway and leave your lips and tongue relaxed in the centre. Look in a mirror: your lips should not push forward as they do for the French eu or o.",
  ʊ: "Round your lips only slightly and let your tongue sit a little lower than for the French ou. Say full, then fool: full should be shorter, with looser lips.",
  ɜː: "Leave your tongue flat in the middle of your mouth, keep your lips relaxed and hold the vowel. Look in a mirror: your lips should not round as they do for the French eu.",
  ə: "Let this vowel stay short and neutral, with the jaw almost closed. Say the word again and listen: it should take much less time than the stressed vowel.",
  ɛ: "Open your mouth a little and keep the vowel short, as in the French è. Say bed, then bad: your jaw should drop further only for bad.",
  ɑː: "Drop your jaw, pull your tongue low and back, and hold the vowel. Check in a mirror: your mouth should be wide open and your lips unrounded.",
  ɒ: "Drop your jaw, pull your tongue low and back, and round your lips slightly. Keep it short: your mouth should be more open than for the French o.",
  ɔː: "Round your lips, lower the back of your tongue and hold the vowel. Say the word slowly: your lips should stay in the same position until the vowel ends.",
  uː: "Push your lips into a small circle, raise the back of your tongue and hold the vowel. Say fool, then full: fool should last clearly longer.",
  s: "Keep your tongue behind your teeth and let a thin stream of air through, with no voice. Touch your throat: it should not vibrate.",
  z: "Place your tongue as for /s/ and add your voice until the sound ends. Touch your throat: it should still vibrate on the last sound of the word.",
  ʃ: "Draw your tongue back from your teeth, push your lips forward and let the air rush through. Hold the sound: it should be lower and softer than /s/.",
  ʒ: "Place your mouth as for the French j and keep your voice on. Touch your throat: the vibration should last as long as the sound.",
  tʃ: "Press the tip of your tongue behind your top teeth, then release it into /ʃ/ in one movement. Say ship, then chip: only chip should begin with a small stop.",
  dʒ: "Press the tip of your tongue behind your top teeth, then release it into the French j with your voice on. Touch the ridge with your tongue first: without that stop, only /ʒ/ comes out.",
  ŋ: "Raise the back of your tongue to the soft palate and let the sound come through your nose. Hold the last sound of sing: no /ɡ/ should pop out when you stop.",
  f: "Rest your top teeth on your lower lip and blow without using your voice. Touch your throat: it should not vibrate.",
  v: "Rest your top teeth on your lower lip and keep your voice on until the sound ends. Touch your throat: it should vibrate.",
  w: "Push your lips into a tight circle, then open them quickly into the vowel. Look in a mirror: your teeth should never touch your lower lip.",
  j: "Raise the front of your tongue close to the palate, then slide straight into the vowel. Say the two sounds without a pause: there should be no extra syllable between them.",
  m: NASAL_NOTE,
  n: NASAL_NOTE,
  p: ASPIRATED_NOTE,
  t: ASPIRATED_NOTE,
  k: ASPIRATED_NOTE,
  b: VOICED_STOP_NOTE,
  d: VOICED_STOP_NOTE,
  ɡ: VOICED_STOP_NOTE,
  eɪ: GLIDE_NOTE,
  aɪ: GLIDE_NOTE,
  ɔɪ: GLIDE_NOTE,
  aʊ: GLIDE_NOTE,
  oʊ: GLIDE_NOTE,
  əʊ: GLIDE_NOTE,
  ɪə: CENTRING_NOTE,
  eə: CENTRING_NOTE,
  ʊə: CENTRING_NOTE,
  aɪə: CENTRING_NOTE,
  aʊə: CENTRING_NOTE,
};

const PAST_ENDING_NOTES: Readonly<Record<"t" | "d" | "ɪd", string>> = {
  t: "Go straight from the last consonant into a light /t/, with no vowel between them. Count the syllables on your fingers: the -ed ending should not add one.",
  d: "Keep your voice on and finish with a light /d/, with no vowel before it. Count the syllables on your fingers: the -ed ending should not add one.",
  ɪd: "Finish with a short, weak /ɪd/, because this verb already ends in a /t/ or /d/ sound. Count the syllables on your fingers: here the -ed ending adds exactly one.",
};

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
