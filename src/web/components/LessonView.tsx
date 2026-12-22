import { type ReactNode, useEffect, useState } from "react";
import { REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import type { Beat, Lesson } from "../lib/lesson";
import { SoundText } from "./Ipa";
import { MouthView } from "./MouthView";
import { RadioGroup } from "./RadioGroup";

const SLIP_SHOWN_MS = 1100;

export type LessonSide = "slip" | "aim";

export interface LessonSides {
  side: LessonSide;
  choose: (side: LessonSide) => void;
}

export function useLessonSides(hasSlip: boolean, opensOnSlip = true): LessonSides {
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION);
  const startsOnSlip = hasSlip && opensOnSlip && !prefersReducedMotion;
  const [side, setSide] = useState<LessonSide>(startsOnSlip ? "slip" : "aim");
  const [isOpening, setIsOpening] = useState(startsOnSlip);

  useEffect(() => {
    if (!isOpening) return;
    const timer = window.setTimeout(() => {
      setIsOpening(false);
      setSide("aim");
    }, SLIP_SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [isOpening]);

  return {
    side: hasSlip ? side : "aim",
    choose: (next) => {
      setIsOpening(false);
      setSide(next);
    },
  };
}

interface LessonSwitchProps {
  lesson: Lesson;
  sides: LessonSides;
}

export function LessonSwitch({ lesson: { aim, slip }, sides }: LessonSwitchProps) {
  if (!slip) {
    return (
      <p className="lesson-aim">
        <SoundText>{aim.label}</SoundText>
      </p>
    );
  }
  return (
    <RadioGroup
      label="What the drawing shows"
      options={[
        { value: "slip", label: slip.label },
        { value: "aim", label: aim.label },
      ]}
      value={sides.side}
      onChange={sides.choose}
      className="lesson-switch"
      optionClassName="lesson-option"
      renderLabel={(label) => <SoundText>{label}</SoundText>}
    />
  );
}

function BeatsView({ beats }: { beats: readonly Beat[] }) {
  const keyed = beats.map((beat, position) => ({ ...beat, position }));
  const strong = beats.findIndex(({ weight }) => weight === "strong");
  const description =
    strong < 0
      ? `${beats.length} equal beats.`
      : `${beats.length} ${beats.length === 1 ? "beat" : "beats"}, the strong one is number ${strong + 1}.`;
  return (
    <div className="beats" role="img" aria-label={description}>
      {keyed.map(({ position, text, weight }) => (
        <span key={position} className="beat" data-weight={weight}>
          <span className="ipa">{text}</span>
        </span>
      ))}
    </div>
  );
}

interface LessonViewProps {
  lesson: Lesson;
  side: LessonSide;
  children?: ReactNode;
}

export function LessonView({ lesson, side, children }: LessonViewProps) {
  const { aim, slip } = lesson;
  const shown = side === "slip" && slip ? slip : aim;
  const { view } = shown;
  const notes = slip ? [slip, aim] : [aim];
  return (
    <>
      <div className="lesson-drawing">
        {view.kind === "sound" ? (
          <MouthView symbol={view.symbol} />
        ) : (
          <BeatsView beats={view.beats} />
        )}
      </div>
      <div className="lesson-note">
        <div className="lesson-text">
          {notes.map((one) => (
            <p key={one.label} aria-hidden={one !== shown}>
              <SoundText>{one.note}</SoundText>
            </p>
          ))}
        </div>
        {children}
      </div>
    </>
  );
}
