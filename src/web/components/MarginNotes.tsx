import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import type { Drill, ReadingResult, WordAssessment } from "../../shared/types";
import type { Player } from "../audio/player";
import { REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import { lessonForSound } from "../lib/lesson";
import { placeNotes } from "../lib/placement";
import { findDrillForSound, isMarked, lowestSound, MARK_LABELS } from "../lib/reading";
import { Transcription } from "./Ipa";
import { LessonView } from "./LessonView";
import { WordNotes } from "./WordNotes";

const WORD_OFFSET = 14;
const LINE_DROP = 5;
const LINE_DROP_IPA = 24;
const PAGE_EDGE = 34;
const BAR_HALF = 4;
const DRAWING_MIN = 220;
const DRAWING_MAX = 430;
const DRAWING_SHARE = 0.4;

interface MarginNotesProps {
  reading: ReadingResult;
  selected: number | null;
  player: Player;
  drills: readonly Drill[];
  onSelect: (index: number) => void;
  onDrill: (drill: Drill) => void;
}

export function MarginNotes({
  reading,
  selected,
  player,
  drills,
  onSelect,
  onDrill,
}: MarginNotesProps) {
  const aside = useRef<HTMLElement>(null);
  const thread = useRef<SVGPathElement>(null);
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION);
  const { accent, words } = reading;
  const shown = words.flatMap((word, index) =>
    isMarked(word) || index === selected ? [index] : [],
  );

  const drawThread = useEffectEvent((noteTop?: number) => {
    const margin = aside.current;
    const path = thread.current;
    if (!margin || !path) return;
    const page = document.querySelector(".page")?.getBoundingClientRect();
    const studio = margin.parentElement?.getBoundingClientRect();
    const word = document.querySelector(`[data-word-index="${selected}"]`);
    const note = margin.querySelector<HTMLElement>(".note[data-open]");
    if (!page || !studio || !word || !note) {
      path.removeAttribute("d");
      return;
    }
    const from = word.getBoundingClientRect();
    const box = margin.getBoundingClientRect();
    const top = box.top + (noteTop ?? note.offsetTop - margin.scrollTop) + BAR_HALF;
    const isWordVisible = from.bottom > page.top + 8 && from.bottom < page.bottom - 4;
    const isNoteVisible = top > box.top && top < box.bottom;
    if (!isWordVisible || !isNoteVisible) {
      path.removeAttribute("d");
      return;
    }
    const drop = document.querySelector(".reading[data-ipa]") ? LINE_DROP_IPA : LINE_DROP;
    const lineY = from.bottom + drop - studio.top;
    path.setAttribute(
      "d",
      `M${from.left - studio.left} ${lineY}H${page.right - PAGE_EDGE - studio.left}L${box.left - studio.left} ${top - studio.top}`,
    );
  });

  const place = useEffectEvent((isNewChoice: boolean) => {
    const margin = aside.current;
    if (!margin) return;
    const notes = [...margin.querySelectorAll<HTMLElement>(".note")];
    if (notes.length === 0) return;
    const room = margin.clientHeight;
    const open = notes.findIndex((note) => note.dataset.open !== undefined);
    const opened = notes[open];
    const drawing = opened?.querySelector<HTMLElement>(".lesson-drawing");
    if (opened && drawing) {
      const others = notes.reduce((total, note) => total + note.offsetHeight, -opened.offsetHeight);
      const rest = opened.offsetHeight - drawing.offsetHeight;
      const free = room - others - rest;
      const height =
        free >= DRAWING_MIN
          ? Math.min(DRAWING_MAX, free)
          : Math.max(DRAWING_MIN, room * DRAWING_SHARE);
      margin.style.setProperty("--drawing-h", `${Math.floor(height)}px`);
    }
    const heights = notes.map((note) => note.offsetHeight);
    const marginTop = margin.getBoundingClientRect().top;
    const wanted = notes.map((note) => {
      const word = document.querySelector(`[data-word-index="${note.dataset.note}"]`);
      return (word?.getBoundingClientRect().top ?? 0) - marginTop - WORD_OFFSET;
    });
    const tops = placeNotes({ heights, wanted, open: open < 0 ? null : open, room });
    for (const [index, note] of notes.entries()) note.style.top = `${tops[index]}px`;
    const bottom = (tops.at(-1) ?? 0) + (heights.at(-1) ?? 0);
    margin.style.setProperty("--notes-h", `${Math.max(room, bottom)}px`);

    const openTop = tops[open] ?? 0;
    const overflow = Math.max(0, bottom - room);
    if (isNewChoice && overflow > 0 && opened) {
      const lowest = Math.max(0, room - (heights[open] ?? 0));
      const beside = Math.max(0, Math.min(lowest, wanted[open] ?? 0));
      const target = Math.max(0, Math.min(overflow, openTop - beside));
      margin.scrollTo({ top: target, behavior: prefersReducedMotion ? "auto" : "smooth" });
      drawThread(openTop - target);
      return;
    }
    drawThread(openTop - margin.scrollTop);
  });

  const placementKey = `${reading.id}:${selected}`;
  useLayoutEffect(() => {
    if (placementKey) place(true);
  }, [placementKey]);

  useEffect(() => {
    const margin = aside.current;
    const page = document.querySelector(".page");
    if (!margin || !page || !placementKey) return;
    const follow = () => {
      margin.dataset.following = "";
      place(false);
    };
    const settle = () => delete margin.dataset.following;
    const slide = () => drawThread();
    const resizing = new ResizeObserver(() => place(false));
    for (const element of [margin, page, page.querySelector(".reading")]) {
      if (element) resizing.observe(element);
    }
    const opened = margin.querySelector(".note[data-open]");
    if (opened) resizing.observe(opened);
    page.addEventListener("scroll", follow, { passive: true });
    page.addEventListener("scrollend", settle);
    margin.addEventListener("scroll", slide, { passive: true });
    return () => {
      resizing.disconnect();
      page.removeEventListener("scroll", follow);
      page.removeEventListener("scrollend", settle);
      margin.removeEventListener("scroll", slide);
      settle();
    };
  }, [placementKey]);

  return (
    <>
      <aside ref={aside} className="margin" aria-label="Margin notes">
        {shown.length === 0 ? (
          <ClearReading reading={reading} drills={drills} onDrill={onDrill} />
        ) : (
          <div className="notes">
            {shown.map((index) => {
              const word = words[index];
              if (!word) return null;
              const isOpen = index === selected;
              return (
                <section
                  key={index}
                  className="note"
                  data-note={index}
                  data-mark={word.mark}
                  data-open={isOpen || undefined}
                >
                  {isOpen ? (
                    <WordNotes words={words} index={index} accent={accent} player={player} />
                  ) : (
                    <NoteRow word={word} accent={accent} onOpen={() => onSelect(index)} />
                  )}
                </section>
              );
            })}
          </div>
        )}
      </aside>
      <svg className="thread" aria-hidden="true">
        <path ref={thread} data-mark={selected === null ? undefined : words[selected]?.mark} />
      </svg>
    </>
  );
}

interface NoteRowProps {
  word: WordAssessment;
  accent: string;
  onOpen: () => void;
}

function NoteRow({ word, accent, onOpen }: NoteRowProps) {
  const { accuracyScore, mark } = word;
  return (
    <button type="button" className="note-row" onClick={onOpen}>
      <strong lang={accent}>{word.word}</strong>
      {word.ipa !== "" && (
        <span className="ipa">
          /<Transcription word={word} />/
        </span>
      )}
      <span className="note-state">
        {MARK_LABELS[mark]}
        {accuracyScore !== null && mark !== "added" && <b>{Math.round(accuracyScore)}</b>}
      </span>
    </button>
  );
}

interface ClearReadingProps {
  reading: ReadingResult;
  drills: readonly Drill[];
  onDrill: (drill: Drill) => void;
}

export function ClearReading({ reading: { words }, drills, onDrill }: ClearReadingProps) {
  const lowest = lowestSound(words);
  const drill = lowest && findDrillForSound(drills, lowest.symbol, lowest.trapFamily);
  const source = lowest && words.find(({ phonemes }) => phonemes.includes(lowest));
  const lesson = source && lessonForSound(source, source.phonemes.indexOf(lowest));
  return (
    <section className="margin-lead">
      <h2>Every word was clear</h2>
      {lowest && (
        <p className="guidance">
          The lowest sound was <span className="ipa">/{lowest.symbol}/</span>, at{" "}
          {Math.round(lowest.score)}.
        </p>
      )}
      {lesson && <LessonView lesson={lesson} side="aim" />}
      {drill && (
        <button type="button" className="coral-button" onClick={() => onDrill(drill)}>
          Drill this sound
        </button>
      )}
    </section>
  );
}
