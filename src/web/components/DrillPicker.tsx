import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
import { TRAP_FAMILIES } from "../../shared/scoring";
import type { Accent, Drill } from "../../shared/types";
import { pluralize } from "../lib/format";
import { Popover } from "./Popover";

const DRILL_POPOVER = "drill-picker";

interface DrillPickerProps {
  drills: readonly Drill[];
  currentId: string | null;
  isOpen: boolean;
  title: string;
  accent: Accent;
  disabled: boolean;
  onChoose: (drill: Drill) => void;
  onChooseOpen: () => void;
  onEdit: () => void;
}

export function DrillPicker({
  drills,
  currentId,
  isOpen,
  title,
  accent,
  disabled,
  onChoose,
  onChooseOpen,
  onEdit,
}: DrillPickerProps) {
  const popover = useRef<HTMLDivElement>(null);
  const items = () => [...(popover.current?.querySelectorAll<HTMLElement>(".drill") ?? [])];

  const focusCurrent = () => {
    const all = items();
    const current = all.find((item) => item.getAttribute("aria-current") === "true") ?? all[0];
    current?.focus();
    current?.scrollIntoView({ block: "nearest" });
  };

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = items();
    const focused = all.indexOf(document.activeElement as HTMLElement);
    const targets: Record<string, number> = {
      ArrowDown: (focused + 1) % all.length,
      ArrowUp: (Math.max(focused, 0) - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    all[target]?.focus();
  };

  const closeThen = (action: () => void) => () => {
    popover.current?.hidePopover();
    action();
  };

  return (
    <>
      <h1 className="reading-title" lang={accent}>
        <button
          type="button"
          className="picker-button"
          popoverTarget={DRILL_POPOVER}
          disabled={disabled}
        >
          {title}
          <span className="sr-only">, choose another text</span>
          <ChevronDown size={24} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </h1>
      <Popover
        ref={popover}
        id={DRILL_POPOVER}
        label="Choose a text"
        className="drill-popover"
        onOpen={focusCurrent}
        onKeyDown={moveFocus}
      >
        <div className="drill-own">
          <button type="button" className="drill" onClick={closeThen(onEdit)}>
            <span className="drill-title">Paste your own text</span>
          </button>
          <button
            type="button"
            className="drill"
            aria-current={isOpen || undefined}
            onClick={closeThen(onChooseOpen)}
          >
            <span className="drill-title">Read without a text</span>
          </button>
        </div>
        {TRAP_FAMILIES.map((family) => {
          const group = drills.filter(({ trapFamily }) => trapFamily === family.id);
          if (group.length === 0) return null;
          const headingId = `drills-${family.id}`;
          return (
            <section key={family.id} aria-labelledby={headingId}>
              <h2 id={headingId} className="drill-family">
                {family.name}
              </h2>
              <ul>
                {group.map((drill) => (
                  <li key={drill.id}>
                    <button
                      type="button"
                      className="drill"
                      aria-current={drill.id === currentId || undefined}
                      onClick={closeThen(() => onChoose(drill))}
                    >
                      <span className="drill-title" lang={accent}>
                        {drill.title}
                      </span>
                      <span className="drill-count">{pluralize(drill.wordCount, "word")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </Popover>
    </>
  );
}
