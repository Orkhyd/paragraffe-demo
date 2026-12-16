import { countWords } from "../../shared/scoring";
import type { Accent, Drill } from "../../shared/types";
import { pluralize } from "../lib/format";
import type { IpaDisplay } from "../lib/reading";
import { OWN_TEXT_TITLE, type Source } from "../lib/studioState";
import { DrillPicker } from "./DrillPicker";
import { RadioGroup, type RadioOption } from "./RadioGroup";

const IPA_OPTIONS: readonly RadioOption<IpaDisplay>[] = [
  { value: "marked", label: "Marked", description: "Marked words" },
  { value: "all", label: "All", description: "All words" },
  { value: "off", label: "Off" },
];

interface SourceBarProps {
  source: Source | null;
  drills: readonly Drill[];
  accent: Accent;
  isBusy: boolean;
  onChooseDrill: (drill: Drill) => void;
  ipaDisplay: IpaDisplay | null;
  onIpaDisplayChange: (display: IpaDisplay) => void;
  draft: string | null;
  maxWords: number;
  onEdit: () => void;
  onUseText: () => void;
  onCancelEdit: () => void;
}

export function SourceBar({
  source,
  drills,
  accent,
  isBusy,
  onChooseDrill,
  ipaDisplay,
  onIpaDisplayChange,
  draft,
  maxWords,
  onEdit,
  onUseText,
  onCancelEdit,
}: SourceBarProps) {
  const drill = drills.find(({ id }) => id === source?.drillId);
  const isEditing = draft !== null;
  const title = source?.drillId ? source.title : source ? OWN_TEXT_TITLE : "Drills";

  return (
    <div className="source-bar">
      <DrillPicker
        drills={drills}
        currentId={source?.drillId ?? null}
        title={title}
        accent={accent}
        disabled={isBusy || isEditing}
        onChoose={onChooseDrill}
      />
      {isEditing ? (
        <DraftControls
          draft={draft}
          maxWords={maxWords}
          onUseText={onUseText}
          onCancelEdit={onCancelEdit}
        />
      ) : (
        <>
          {source && (
            <p className="source-meta">
              {pluralize(countWords(source.paragraph), "word")}
              {drill && drill.targetSounds.length > 0 && (
                <span className="target-sounds">
                  <span className="sr-only">Target sounds: </span>
                  {drill.targetSounds.map((sound) => (
                    <span key={sound} className="ipa">
                      {sound}
                    </span>
                  ))}
                </span>
              )}
            </p>
          )}
          <div className="source-actions">
            {ipaDisplay && (
              <div className="ipa-control">
                <span aria-hidden="true">Show IPA</span>
                <RadioGroup
                  label="Show IPA"
                  options={IPA_OPTIONS}
                  value={ipaDisplay}
                  onChange={onIpaDisplayChange}
                  className="ipa-switch"
                  optionClassName="ipa-option"
                  disabled={isBusy}
                />
              </div>
            )}
            <button
              type="button"
              className="button button-quiet"
              disabled={isBusy || !source}
              onClick={onEdit}
            >
              Paste your own text
            </button>
          </div>
        </>
      )}
    </div>
  );
}

interface DraftControlsProps {
  draft: string;
  maxWords: number;
  onUseText: () => void;
  onCancelEdit: () => void;
}

function DraftControls({ draft, maxWords, onUseText, onCancelEdit }: DraftControlsProps) {
  const count = countWords(draft);
  const excess = count - maxWords;
  return (
    <>
      <p className="draft-count" data-over={excess > 0 || undefined}>
        {excess > 0
          ? `${pluralize(count, "word")}, ${excess} over the limit of ${maxWords}`
          : `${count} of ${pluralize(maxWords, "word")}`}
      </p>
      <div className="source-actions">
        <button
          type="button"
          className="button"
          disabled={count === 0 || excess > 0}
          onClick={onUseText}
        >
          Use this text
        </button>
        <button type="button" className="button button-quiet" onClick={onCancelEdit}>
          Cancel
        </button>
      </div>
    </>
  );
}
