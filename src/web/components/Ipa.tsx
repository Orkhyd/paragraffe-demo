import type { WordAssessment } from "../../shared/types";
import { glossParts } from "../lib/reading";

const QUOTED_SOUND = /(\/[^\s/]{1,24}\/)/;

export function Transcription({ word }: { word: WordAssessment }) {
  const parts = glossParts(word).map((part, position) => ({ ...part, position }));
  return (
    <>
      {parts.map(({ text, failed, position }) =>
        failed ? <b key={position}>{text}</b> : <span key={position}>{text}</span>,
      )}
    </>
  );
}

export function SoundText({ children }: { children: string }) {
  const pieces = children.split(QUOTED_SOUND).map((text, position) => ({ text, position }));
  return (
    <>
      {pieces.map(({ text, position }) =>
        QUOTED_SOUND.test(text) ? (
          <span key={position} className="ipa">
            {text}
          </span>
        ) : (
          text
        ),
      )}
    </>
  );
}
