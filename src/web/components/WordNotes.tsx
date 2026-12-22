import { Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { scoreToBand } from "../../shared/scoring";
import type { Accent, WordAssessment } from "../../shared/types";
import type { Player } from "../audio/player";
import { hasAudio } from "../audio/timeline";
import { lessonForSound, lessonForWord, phraseAround, weakestSound } from "../lib/lesson";
import { sayWord, stopModelVoice, useHasModelVoice } from "../lib/modelVoice";
import { MARK_LABELS } from "../lib/reading";
import { useStore } from "../lib/store";
import { SoundText, Transcription } from "./Ipa";
import { LessonSwitch, LessonView, useLessonSides } from "./LessonView";

interface WordNotesProps {
  words: readonly WordAssessment[];
  index: number;
  accent: Accent;
  player: Player;
  onClose?: () => void;
}

function verdict({ accuracyScore, mark }: WordAssessment): string {
  if (mark === "omitted") return "Omitted: in the text, but not heard";
  if (mark === "added") return "Added: heard, but not in the text";
  const label = MARK_LABELS[mark];
  return accuracyScore === null ? label : `${label}, ${Math.round(accuracyScore)} out of 100`;
}

export function WordNotes({ words, index, accent, player, onClose }: WordNotesProps) {
  const word = words[index];
  const [chosenSound, setChosenSound] = useState<number | null>(null);
  const mainLesson = word ? lessonForWord(word) : null;
  const lesson = word && chosenSound !== null ? lessonForSound(word, chosenSound) : mainLesson;
  const sides = useLessonSides(mainLesson?.slip != null);
  if (!word) return null;

  const mainSound = mainLesson?.aim.view.kind === "sound" ? weakestSound(word) : null;
  const chooseSound = (sound: number) => {
    setChosenSound(sound === mainSound || sound === chosenSound ? null : sound);
    sides.choose("aim");
  };

  return (
    <div className="word-notes">
      <header className="note-head">
        <h2 className="note-word">
          <span lang={accent}>{word.word}</span>
          {word.ipa !== "" && (
            <span className="ipa">
              /<Transcription word={word} />/
            </span>
          )}
        </h2>
        {lesson && <LessonSwitch lesson={lesson} sides={sides} />}
        {onClose && (
          <button
            type="button"
            className="note-close"
            aria-label="Close the note"
            onClick={onClose}
          >
            <X size={22} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </header>
      {lesson ? (
        <LessonView lesson={lesson} side={sides.side}>
          <HearButton
            word={word}
            index={index}
            accent={accent}
            player={player}
            onSide={sides.choose}
          />
        </LessonView>
      ) : (
        <PlainNote words={words} index={index} accent={accent}>
          <HearButton word={word} index={index} accent={accent} player={player} />
        </PlainNote>
      )}
      <footer className="note-foot">
        <p className="verdict">{verdict(word)}</p>
        <Sounds word={word} chosen={chosenSound ?? mainSound} onChoose={chooseSound} />
      </footer>
    </div>
  );
}

interface PlainNoteProps {
  words: readonly WordAssessment[];
  index: number;
  accent: Accent;
  children: React.ReactNode;
}

function PlainNote({ words, index, accent, children }: PlainNoteProps) {
  const word = words[index];
  if (!word) return null;
  const { after, before } = phraseAround(words, index);
  const isAdded = word.mark === "added";
  return (
    <>
      <p className="note-phrase" lang={accent}>
        {before} {isAdded ? <del>{word.word}</del> : <strong>{word.word}</strong>} {after}
      </p>
      {word.articulationNote && (
        <div className="lesson-note">
          <p className="lesson-text">
            <SoundText>{word.articulationNote}</SoundText>
          </p>
          {children}
        </div>
      )}
    </>
  );
}

interface HearButtonProps {
  word: WordAssessment;
  index: number;
  accent: Accent;
  player: Player;
  onSide?: (side: "slip" | "aim") => void;
}

function HearButton({ word, index, accent, player, onSide }: HearButtonProps) {
  const hasRecording = useStore(player.state, ({ ready }) => ready) && hasAudio(word);
  const hasModel = useHasModelVoice(accent) && word.mark !== "added";
  const latestRun = useRef(0);

  useEffect(
    () => () => {
      latestRun.current += 1;
      stopModelVoice();
    },
    [],
  );

  if (!hasRecording && !hasModel) return null;
  const label = hasRecording ? (hasModel ? "Hear both" : "Hear yourself") : "Hear it";

  const hear = async () => {
    latestRun.current += 1;
    const run = latestRun.current;
    stopModelVoice();
    if (hasRecording) {
      onSide?.("slip");
      await player.playWord(index);
      if (run !== latestRun.current) return;
    }
    onSide?.("aim");
    if (hasModel) sayWord(word.word, accent);
  };

  return (
    <button type="button" className="hear-button" onClick={() => void hear()}>
      <Volume2 size={20} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

interface SoundsProps {
  word: WordAssessment;
  chosen: number | null;
  onChoose: (index: number) => void;
}

function Sounds({ word, chosen, onChoose }: SoundsProps) {
  const sounds = word.phonemes
    .map((phoneme, position) => ({ ...phoneme, position }))
    .filter(({ symbol }) => symbol !== "");
  if (sounds.length === 0) return null;
  return (
    <ul className="sounds-list" aria-label="Score of each sound">
      {sounds.map(({ position, score, symbol }) => (
        <li key={position}>
          <button
            type="button"
            className="sound"
            data-band={scoreToBand(score)}
            aria-pressed={position === chosen}
            aria-label={`${symbol}, ${Math.round(score)} out of 100`}
            onClick={() => onChoose(position)}
          >
            <span className="ipa">{symbol}</span> {Math.round(score)}
          </button>
        </li>
      ))}
    </ul>
  );
}
