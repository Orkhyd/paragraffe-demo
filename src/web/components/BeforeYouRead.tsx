import { X } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Accent, TrapFamilyId } from "../../shared/types";
import { STRESS_MARK, splitExample } from "../lib/ledger";
import { lessonForTarget, type TargetSound } from "../lib/lesson";
import type { Phase } from "../lib/studioState";
import { LessonSwitch, LessonView, useLessonSides } from "./LessonView";

interface BeforeYouReadProps {
  accent: Accent;
  phase: Phase;
  isOpenReading: boolean;
  family: TrapFamilyId | null;
  targetSounds: readonly string[];
}

export function BeforeYouRead({
  accent,
  phase,
  isOpenReading,
  family,
  targetSounds,
}: BeforeYouReadProps) {
  const targets = family
    ? targetSounds.flatMap((symbol) => lessonForTarget(symbol, family) ?? [])
    : [];
  const [chosen, setChosen] = useState<string | null>(null);
  const open = targets.find(({ symbol }) => symbol === chosen) ?? targets[0];

  return (
    <aside
      className="margin"
      aria-label="Before you read"
      inert={phase === "recording"}
      data-quiet={phase === "recording" || undefined}
    >
      <section className="margin-lead">
        <h2>{phase === "scoring" ? "Scoring your reading" : "Before you read"}</h2>
        <p className="guidance">
          {phase === "scoring"
            ? "Your notes will appear here, each one beside its word."
            : isOpenReading
              ? "Read anything aloud from a book, an article or a screen, at your normal speed. Don't stop to correct yourself. What you said and your marks will appear on the page when you finish."
              : "Read the whole text at your normal speed. Don't stop to correct yourself. Your marks will appear on the text when you finish."}
        </p>
      </section>
      {open && phase !== "scoring" && (
        <section className="targets" aria-label="Sounds in this text">
          {targets.map((target) =>
            target === open ? (
              <TargetNote key={target.symbol} target={target} accent={accent} />
            ) : (
              <button
                key={target.symbol}
                type="button"
                className="note-row"
                onClick={() => setChosen(target.symbol)}
              >
                <span className="ipa target-symbol">/{target.symbol}/</span>
                <Example target={target} accent={accent} />
              </button>
            ),
          )}
        </section>
      )}
    </aside>
  );
}

function Example({ target: { example }, accent }: { target: TargetSound; accent: Accent }) {
  if (!example) return null;
  const [before, spelling, after] = splitExample(example);
  return (
    <span className="example">
      as in{" "}
      <span lang={accent}>
        {before}
        <strong>{spelling}</strong>
        {after}
      </span>
    </span>
  );
}

interface TargetNoteProps {
  target: TargetSound;
  accent: Accent;
  children?: ReactNode;
  foot?: string;
  onClose?: () => void;
}

export function TargetNote({ target, accent, children, foot, onClose }: TargetNoteProps) {
  const { lesson, symbol } = target;
  const sides = useLessonSides(lesson.slip !== null, false);
  return (
    <div className="target-note">
      <header className="note-head">
        <h3 className="note-word">
          {symbol === STRESS_MARK ? <span>Stress</span> : <span className="ipa">/{symbol}/</span>}
          <Example target={target} accent={accent} />
        </h3>
        <LessonSwitch lesson={lesson} sides={sides} />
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
      <LessonView lesson={lesson} side={sides.side}>
        {children}
      </LessonView>
      {foot && <p className="note-foot verdict">{foot}</p>}
    </div>
  );
}
