import { countWords } from "../../shared/scoring";
import type { Accent, Drill, ReadingResult } from "../../shared/types";
import { pluralize } from "../lib/format";
import { OPEN_READING_TITLE, OWN_TEXT_TITLE, type Source } from "../lib/studioState";
import { summarizeReading } from "../lib/summary";
import { DrillPicker } from "./DrillPicker";

interface SourceBarProps {
  source: Source;
  reading: ReadingResult | null;
  drills: readonly Drill[];
  accent: Accent;
  isBusy: boolean;
  isEditing: boolean;
  hasIpa: boolean;
  sampleNotice: React.ReactNode;
  onChooseDrill: (drill: Drill) => void;
  onChooseOpen: () => void;
  onEdit: () => void;
  onIpaChange: (shown: boolean) => void;
}

export function titleOf(source: Source): string {
  if (source.drillId) return source.title;
  return source.mode === "open" ? OPEN_READING_TITLE : OWN_TEXT_TITLE;
}

export function SourceBar({
  source,
  reading,
  drills,
  accent,
  isBusy,
  isEditing,
  hasIpa,
  sampleNotice,
  onChooseDrill,
  onChooseOpen,
  onEdit,
  onIpaChange,
}: SourceBarProps) {
  const paragraph = reading?.paragraph ?? source.paragraph;
  const isWaitingForSpeech = source.mode === "open" && paragraph === "";
  const description = reading
    ? summarizeReading(reading)
    : isWaitingForSpeech
      ? "No text needed. Say anything you like."
      : `${pluralize(countWords(paragraph), "word")} to read aloud.`;

  return (
    <div className="source">
      {isEditing ? (
        <h1 className="reading-title">{OWN_TEXT_TITLE}</h1>
      ) : (
        <DrillPicker
          drills={drills}
          currentId={source.drillId}
          isOpen={source.mode === "open"}
          title={titleOf(source)}
          accent={accent}
          disabled={isBusy}
          onChoose={onChooseDrill}
          onChooseOpen={onChooseOpen}
          onEdit={onEdit}
        />
      )}
      {!isEditing && (
        <div className="source-line">
          <p className="summary">
            {description} {sampleNotice}
          </p>
          {reading && (
            <button
              type="button"
              className="ipa-toggle"
              aria-pressed={hasIpa}
              onClick={() => onIpaChange(!hasIpa)}
            >
              Show IPA
            </button>
          )}
        </div>
      )}
    </div>
  );
}
