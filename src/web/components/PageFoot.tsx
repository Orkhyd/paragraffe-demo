import type { EngineMode } from "../../shared/types";
import { Popover } from "./Popover";

const ENGINE_POPOVER = "engine-status";

const SHORTCUTS = [
  { keys: ["R"], action: "Record or stop" },
  { keys: ["P"], action: "Play or pause" },
  { keys: ["N", "Shift N"], action: "Next or previous marked word" },
  { keys: ["Left", "Right"], action: "Move between words" },
  { keys: ["Enter"], action: "Open and play a word" },
  { keys: ["Esc"], action: "Close the note" },
];

interface PageFootProps {
  engine: EngineMode | null;
  astraConfigured: boolean;
  isEngineDown: boolean;
  hasLetterShortcuts: boolean;
  onLetterShortcutsChange: (enabled: boolean) => void;
}

export function PageFoot({
  engine,
  astraConfigured,
  isEngineDown,
  hasLetterShortcuts,
  onLetterShortcutsChange,
}: PageFootProps) {
  return (
    <footer className="page-foot">
      {engine && (
        <EngineStatus engine={engine} astraConfigured={astraConfigured} isDown={isEngineDown} />
      )}
      <KeyboardHelp isEnabled={hasLetterShortcuts} onChange={onLetterShortcutsChange} />
    </footer>
  );
}

interface EngineStatusProps {
  engine: EngineMode;
  astraConfigured: boolean;
  isDown: boolean;
}

function EngineStatus({ engine, astraConfigured, isDown }: EngineStatusProps) {
  const state = isDown ? "error" : engine;
  const label = { azure: "Scored by Azure", demo: "Sample scores", error: "Azure unavailable" }[
    state
  ];

  return (
    <>
      <button
        type="button"
        className="foot-link"
        data-engine={state}
        popoverTarget={ENGINE_POPOVER}
      >
        {label}
      </button>
      <Popover id={ENGINE_POPOVER} label="Scoring engine" className="engine-popover">
        {state === "azure" && (
          <p>
            {astraConfigured
              ? "Your recordings are scored by Azure AI Speech. GPT-6.3 Astra listens to your audio to recover intended words in open reading and write the editor's note."
              : "Your recordings are scored by Azure AI Speech. The scores measure your own voice. Open reading is transcribed by Azure; add an OpenAI key to use GPT-6.3 Astra."}
          </p>
        )}
        {state === "demo" && (
          <p>
            No Azure key is set, so the scores are samples and are never saved to the ledger. Add an
            Azure key on the server to score your own voice.
          </p>
        )}
        {state === "error" && (
          <p>
            Azure didn't answer the last request for scores. Check the Azure key and region on the
            server, then score or record again.
          </p>
        )}
      </Popover>
    </>
  );
}

interface KeyboardHelpProps {
  isEnabled: boolean;
  onChange: (enabled: boolean) => void;
}

function KeyboardHelp({ isEnabled, onChange }: KeyboardHelpProps) {
  return (
    <details className="keyboard-help">
      <summary className="foot-link">Keyboard shortcuts</summary>
      <dl>
        {SHORTCUTS.map(({ keys, action }) => (
          <div key={action}>
            <dt>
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
