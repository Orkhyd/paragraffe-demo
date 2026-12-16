import type { CSSProperties, KeyboardEvent } from "react";
import { useEffect, useRef } from "react";
import type { ReadingResult, WordAssessment } from "../../shared/types";
import type { Player } from "../audio/player";
import {
  describeWord,
  glossedWords,
  glossParts,
  type IpaDisplay,
  isMarked,
  layoutReading,
  type Piece,
  penPositions,
} from "../lib/reading";
import { useStore } from "../lib/store";

const BREAKS_INSIDE = /[-–—/]/;
const LONGEST_UNBROKEN_TOKEN = 28;

function textOf(pieces: readonly Piece[]): string {
  return pieces.map((piece) => (typeof piece === "string" ? piece : piece.text)).join("");
}

function keepsTogether(text: string): boolean {
  return text.length <= LONGEST_UNBROKEN_TOKEN;
}

export function PlainParagraph({ paragraph, lang }: { paragraph: string; lang: string }) {
  const tokens = layoutReading(paragraph, []).map((pieces, position) => ({
    position,
    text: textOf(pieces),
  }));
  return (
    <p lang={lang}>
      {tokens.map(({ position, text }) => {
        const space = position > 0 ? " " : "";
        if (!BREAKS_INSIDE.test(text) || !keepsTogether(text)) return `${space}${text}`;
        return [
          space,
          <span key={position} className="token">
            {text}
          </span>,
        ];
      })}
    </p>
  );
}

interface MarkedParagraphProps {
  reading: ReadingResult;
  display: IpaDisplay;
  selected: number | null;
  tabStop: number;
  player: Player;
  onSelect: (index: number) => void;
  onFocusWord: (index: number) => void;
}

const WORD_STEPS: Record<string, 1 | -1> = { ArrowLeft: -1, ArrowRight: 1 };

export function focusWord(index: number) {
  document.querySelector<HTMLElement>(`[data-word-index="${index}"]`)?.focus();
}

export function MarkedParagraph({
  reading,
  display,
  selected,
  tabStop,
  player,
  onSelect,
  onFocusWord,
}: MarkedParagraphProps) {
  const playingIndex = useStore(player.state, ({ wordIndex }) => wordIndex);
  const paragraphRef = useRef<HTMLParagraphElement>(null);
  const { accent, paragraph, words } = reading;
  const glossed = glossedWords(words, display);
  const pen = penPositions(words);
  const tokens = layoutReading(paragraph, words).map((pieces, position) => ({ pieces, position }));

  useEffect(() => {
    if (playingIndex === null) return;
    paragraphRef.current
      ?.querySelector(`[data-word-index="${playingIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [playingIndex]);

  const handleKey = (event: KeyboardEvent, index: number) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const step = WORD_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    focusWord(Math.max(0, Math.min(words.length - 1, index + step)));
  };

  return (
    <p ref={paragraphRef} lang={accent}>
      {tokens.map(({ pieces, position }) => [
        position > 0 ? " " : "",
        <span key={position} className={keepsTogether(textOf(pieces)) ? "token" : undefined}>
          {pieces.map((piece) => {
            if (typeof piece === "string") return piece;
            const word = words[piece.wordIndex];
            if (!word) return piece.text;
            return (
              <Word
                key={piece.wordIndex}
                index={piece.wordIndex}
                word={word}
                text={piece.text}
                hasGloss={glossed.has(piece.wordIndex)}
                penPosition={pen.get(piece.wordIndex)}
                isSelected={piece.wordIndex === selected}
                isPlaying={piece.wordIndex === playingIndex}
                isTabStop={piece.wordIndex === tabStop}
                onSelect={onSelect}
                onKeyDown={handleKey}
                onFocusWord={onFocusWord}
              />
            );
          })}
        </span>,
      ])}
    </p>
  );
}

interface WordProps {
  index: number;
  word: WordAssessment;
  text: string;
  hasGloss: boolean;
  penPosition: number | undefined;
  isSelected: boolean;
  isPlaying: boolean;
  isTabStop: boolean;
  onSelect: (index: number) => void;
  onKeyDown: (event: KeyboardEvent, index: number) => void;
  onFocusWord: (index: number) => void;
}

function Word({
  index,
  word,
  text,
  hasGloss,
  penPosition,
  isSelected,
  isPlaying,
  isTabStop,
  onSelect,
  onKeyDown,
  onFocusWord,
}: WordProps) {
  return (
    <button
      type="button"
      className="word"
      tabIndex={isTabStop ? 0 : -1}
      data-word-index={index}
      data-mark={word.mark}
      data-playing={isPlaying || undefined}
      aria-pressed={isSelected}
      aria-label={describeWord(word)}
      style={isMarked(word) ? ({ "--i": penPosition } as CSSProperties) : undefined}
      onClick={() => onSelect(index)}
      onKeyDown={(event) => onKeyDown(event, index)}
      onFocus={() => onFocusWord(index)}
    >
      {text}
      {hasGloss && <Gloss word={word} />}
    </button>
  );
}

function Gloss({ word }: { word: WordAssessment }) {
  const parts = glossParts(word).map((part, position) => ({ ...part, position }));
  return (
    <span className="gloss" aria-hidden="true">
      {parts.map(({ text, failed, position }) =>
        failed ? <b key={position}>{text}</b> : <span key={position}>{text}</span>,
      )}
    </span>
  );
}
