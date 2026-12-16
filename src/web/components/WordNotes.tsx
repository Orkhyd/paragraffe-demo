import type { Accent, WordAssessment } from "../../shared/types";
import { MARK_LABELS } from "../lib/reading";
import { PhonemeRows } from "./Scores";

interface WordNotesProps {
  word: WordAssessment;
  accent: Accent;
}

function verdict({ accuracyScore, mark }: WordAssessment): string {
  if (mark === "omitted") return "Omitted. This word is in the text but was not heard.";
  if (mark === "added") return "Added. This word was heard but is not in the text.";
  const label = MARK_LABELS[mark];
  return accuracyScore === null ? label : `${label}, ${Math.round(accuracyScore)} out of 100`;
}

export function WordNotes({ word, accent }: WordNotesProps) {
  const showsPhonemes = word.mark !== "omitted" && word.phonemes.length > 0;
  return (
    <>
      <h2 className="selected-word">
        <span lang={accent}>{word.word}</span>
        {word.ipa !== "" && <span className="selected-ipa">/{word.ipa}/</span>}
      </h2>
      <p className="verdict">{verdict(word)}</p>
      {showsPhonemes && <PhonemeRows phonemes={word.phonemes} accent={accent} />}
      {word.articulationNote && <p className="articulation">{word.articulationNote}</p>}
    </>
  );
}
