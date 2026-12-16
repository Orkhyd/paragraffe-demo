import type { MouseEvent } from "react";
import type { Accent, EngineMode } from "../../shared/types";
import { Popover } from "./Popover";
import { RadioGroup, type RadioOption } from "./RadioGroup";

const ACCENTS: readonly RadioOption<Accent>[] = [
  { value: "en-US", label: "en-US", description: "American English (en-US)" },
  { value: "en-GB", label: "en-GB", description: "British English (en-GB)" },
];

const TABS = [
  { view: "studio", path: "/", label: "Studio" },
  { view: "ledger", path: "/ledger", label: "Phoneme Ledger" },
] as const;

const ENGINE_POPOVER = "engine-status";

interface MastheadProps {
  view: "studio" | "ledger";
  onNavigate: (path: string) => void;
  accent: Accent;
  onAccentChange: (accent: Accent) => void;
  isBusy: boolean;
  engine: EngineMode | null;
  isEngineDown: boolean;
}

export function Masthead({
  view,
  onNavigate,
  accent,
  onAccentChange,
  isBusy,
  engine,
  isEngineDown,
}: MastheadProps) {
  const followTab = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (!isBusy) onNavigate(path);
  };

  return (
    <header className="masthead">
      <div className="brand">
        <svg height="22" viewBox="10 12 47 40" fill="currentColor" aria-hidden="true">
          <path d="M30 12h-6.5a13.5 13.5 0 0 0 0 27H25v13h5zM34 12h5v40h-5zM43 23h5v18h-5zM52 28.5h5v7h-5z" />
        </svg>
        Paragraffe
      </div>
      <nav className="tabs" aria-label="Main">
        {TABS.map((tab) => (
          <a
            key={tab.view}
            className="tab"
            href={tab.path}
            aria-current={tab.view === view ? "page" : undefined}
            aria-disabled={isBusy || undefined}
            onClick={(event) => followTab(event, tab.path)}
          >
            {tab.label}
          </a>
        ))}
      </nav>
      <RadioGroup
        label="Target accent"
        options={ACCENTS}
        value={accent}
        onChange={onAccentChange}
        className="accent-switch"
        optionClassName="accent-option"
        disabled={isBusy}
      />
      {engine && <EngineStatus engine={engine} isDown={isEngineDown} />}
    </header>
  );
}

function EngineStatus({ engine, isDown }: { engine: EngineMode; isDown: boolean }) {
  const state = isDown ? "error" : engine;
  const label = { azure: "Azure", demo: "Demo", error: "Azure unavailable" }[state];

  return (
    <>
      <button type="button" className="engine" data-engine={state} popoverTarget={ENGINE_POPOVER}>
        {label}
      </button>
      <Popover id={ENGINE_POPOVER} label="Scoring engine" className="engine-popover">
        {state === "azure" && (
          <p>Your recordings are scored by Azure AI Speech. The scores measure your own voice.</p>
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
