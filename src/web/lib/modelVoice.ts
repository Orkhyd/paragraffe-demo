import { useSyncExternalStore } from "react";
import type { Accent } from "../../shared/types";

const SPEECH_RATE = 0.85;

type VoiceInfo = Pick<SpeechSynthesisVoice, "default" | "lang" | "localService" | "voiceURI">;

function speech(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;
}

export function pickVoice<T extends VoiceInfo>(voices: readonly T[], accent: Accent): T | null {
  const matching = voices.filter(
    ({ lang, localService }) => localService && lang.replace("_", "-") === accent,
  );
  return matching.find((voice) => voice.default) ?? matching[0] ?? null;
}

function subscribe(onChange: () => void) {
  const synthesis = speech();
  synthesis?.addEventListener?.("voiceschanged", onChange);
  return () => synthesis?.removeEventListener?.("voiceschanged", onChange);
}

function findVoice(accent: Accent): SpeechSynthesisVoice | null {
  return pickVoice(speech()?.getVoices() ?? [], accent);
}

export function useHasModelVoice(accent: Accent): boolean {
  return useSyncExternalStore(subscribe, () => findVoice(accent) !== null);
}

export function stopModelVoice() {
  speech()?.cancel();
}

export function sayWord(word: string, accent: Accent) {
  const synthesis = speech();
  const voice = findVoice(accent);
  if (!synthesis || !voice) return;
  synthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = SPEECH_RATE;
  synthesis.speak(utterance);
}
