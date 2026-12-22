import type { MouseEvent } from "react";
import type { Accent } from "../../shared/types";
import { RadioGroup, type RadioOption } from "./RadioGroup";

const ACCENTS: readonly RadioOption<Accent>[] = [
  { value: "en-US", label: "American", description: "American English (en-US)" },
  { value: "en-GB", label: "British", description: "British English (en-GB)" },
];

const TABS = [
  { view: "studio", path: "/", label: "Studio" },
  { view: "ledger", path: "/ledger", label: "Ledger" },
] as const;

interface MastheadProps {
  view: "studio" | "ledger";
  onNavigate: (path: string) => void;
  accent: Accent;
  onAccentChange: (accent: Accent) => void;
  isBusy: boolean;
}

export function Masthead({ view, onNavigate, accent, onAccentChange, isBusy }: MastheadProps) {
  const followTab = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (!isBusy) onNavigate(path);
  };

  return (
    <header className="masthead">
      <div className="brand">
        <svg height="24" viewBox="10 12 47 40" fill="currentColor" aria-hidden="true">
          <path d="M30 12h-6.5a13.5 13.5 0 0 0 0 27H25v13h5zM34 12h5v40h-5zM43 23h5v18h-5zM52 28.5h5v7h-5z" />
        </svg>
        <span className="brand-name">Paragraffe</span>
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
    </header>
  );
}
