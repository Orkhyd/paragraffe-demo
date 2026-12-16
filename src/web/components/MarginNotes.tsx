import type { Accent, Drill, ReadingResult, WordAssessment } from "../../shared/types";
import { findDrillForSound, isMarked, lowestSound } from "../lib/reading";
import type { Phase } from "../lib/studioState";
import { Quartet } from "./Scores";
import { WordNotes } from "./WordNotes";

interface MarginNotesProps {
  phase: Phase;
  accent: Accent;
  reading: ReadingResult | null;
  selectedWord: WordAssessment | null;
  fresh: boolean;
  isOneColumn: boolean;
  isDemo: boolean;
  drills: readonly Drill[];
  onDrill: (drill: Drill) => void;
  hasLetterShortcuts: boolean;
  onLetterShortcutsChange: (enabled: boolean) => void;
}

export function MarginNotes({
  phase,
  accent,
  reading,
  selectedWord,
  fresh,
  isOneColumn,
  isDemo,
  drills,
  onDrill,
  hasLetterShortcuts,
  onLetterShortcutsChange,
}: MarginNotesProps) {
  const isScoring = phase === "scoring";
  const isSample = reading?.isDemo ?? isDemo;

  return (
    <aside
      className="margin"
      aria-label="Margin notes"
      inert={phase === "recording"}
      data-fresh={fresh || undefined}
    >
      {reading || isScoring ? (
        <section>
          <h2 className="note-title">{isSample ? "Sample reading" : "This reading"}</h2>
          <Quartet scores={reading?.scores ?? null} accent={accent} />
        </section>
      ) : (
        <BeforeYouRead accent={accent} />
      )}
      {reading && !isOneColumn && selectedWord && (
        <section key={reading.words.indexOf(selectedWord)} className="word-notes">
          <WordNotes word={selectedWord} accent={reading.accent} />
        </section>
      )}
      {reading && !selectedWord && (
        <ReadingSummary reading={reading} drills={drills} onDrill={onDrill} />
      )}
      {reading?.editorNote && (
        <section>
          <h2 className="note-title">Editor's note</h2>
          <p className="editor-note">{reading.editorNote}</p>
          <p className="caption">Written by an AI model</p>
        </section>
      )}
      <KeyboardHelp isEnabled={hasLetterShortcuts} onChange={onLetterShortcutsChange} />
    </aside>
  );
}

interface ReadingSummaryProps {
  reading: ReadingResult;
  drills: readonly Drill[];
  onDrill: (drill: Drill) => void;
}

function ReadingSummary({ reading, drills, onDrill }: ReadingSummaryProps) {
  const hasMistakes = reading.words.some(({ mark }) => mark === "missed" || mark === "work");
  if (hasMistakes) {
    return <p className="hint">Select a word in the paragraph to see its sounds.</p>;
  }
  const lowest = lowestSound(reading.words);
  const drill = lowest && findDrillForSound(drills, lowest.symbol, lowest.trapFamily);
  const opening = reading.words.some(isMarked)
    ? "Every word you said was clear."
    : "Every word was clear.";
  return (
    <section>
      <p className="guidance">
        {opening}
        {lowest && (
          <>
            {" "}
            The lowest sound was <span className="ipa">{lowest.symbol}</span>, at{" "}
            {Math.round(lowest.score)}.
          </>
        )}
      </p>
      {drill && (
        <button type="button" className="button note-action" onClick={() => onDrill(drill)}>
          Drill this sound
        </button>
      )}
    </section>
  );
}

function BeforeYouRead({ accent }: { accent: Accent }) {
  return (
    <>
      <section>
        <h2 className="note-title">Before you read</h2>
        <p className="guidance">
          Read the whole paragraph at your normal speed. Don't stop to correct yourself. Your marks
          will appear on the text when you finish.
        </p>
      </section>
      <section>
        <h2 className="note-title">What the marks mean</h2>
        <dl className="marks-key">
          <dt lang={accent}>
            <span className="word" data-mark="work">
              ship
              <span className="gloss">
                ʃ<b>ɪ</b>p
              </span>
            </span>
          </dt>
          <dd>
            <strong>Needs work.</strong> Understandable, but one sound is off.
          </dd>
          <dt lang={accent}>
            <span className="word" data-mark="missed">
              thought
              <span className="gloss">
                <b>θ</b>ɔːt
              </span>
            </span>
          </dt>
          <dd>
            <strong>Missed.</strong> A wrong sound, or a different word.
          </dd>
          <dt lang={accent}>
            <span className="word" data-mark="omitted">
              still
            </span>
          </dt>
          <dd>
            <strong>Omitted.</strong> In the text, but not heard.
          </dd>
          <dt lang={accent}>
            <span className="word" data-mark="added">
              very
            </span>
          </dt>
          <dd>
            <strong>Added.</strong> Heard, but not in the text.
          </dd>
        </dl>
        <p className="caption">A word said well carries no mark.</p>
      </section>
    </>
  );
}

const SHORTCUTS = [
  { keys: ["R"], action: "Record or stop" },
  { keys: ["P"], action: "Play or pause" },
  { keys: ["N", "Shift N"], action: "Next or previous marked word" },
  { keys: ["Left", "Right"], action: "Move between words" },
  { keys: ["Enter"], action: "Open and play a word" },
  { keys: ["Esc"], action: "Clear the selection" },
];

interface KeyboardHelpProps {
  isEnabled: boolean;
  onChange: (enabled: boolean) => void;
}

function KeyboardHelp({ isEnabled, onChange }: KeyboardHelpProps) {
  return (
    <details className="keyboard-help">
      <summary>Keyboard shortcuts</summary>
      <dl>
        {SHORTCUTS.map(({ keys, action }) => (
          <div key={action}>
            <dt className="shortcut-keys">
              {keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <label>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        Use letter shortcuts
      </label>
    </details>
  );
}
