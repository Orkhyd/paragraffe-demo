import { X } from "lucide-react";
import { useState } from "react";
import type { Accent, WordAssessment } from "../../shared/types";
import { WordNotes } from "./WordNotes";

interface NotesSheetProps {
  word: WordAssessment | null;
  accent: Accent;
  onClose: () => void;
}

export function NotesSheet({ word, accent, onClose }: NotesSheetProps) {
  const [shown, setShown] = useState(word);
  if (word && word !== shown) setShown(word);

  return (
    <section
      className="notes-sheet"
      aria-label="Notes on the selected word"
      data-open={word !== null || undefined}
      inert={word === null}
    >
      <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
        <X size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {shown && <WordNotes word={shown} accent={accent} />}
    </section>
  );
}
