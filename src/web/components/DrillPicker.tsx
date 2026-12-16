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
  title: string;
  accent: Accent;
  disabled: boolean;
  onChoose: (drill: Drill) => void;
}

export function DrillPicker({
  drills,
  currentId,
  title,
  accent,
  disabled,
  onChoose,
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

  return (
    <>
      <button
        type="button"
        className="button picker-button"
        popoverTarget={DRILL_POPOVER}
        aria-label={`Choose a drill. Current text: ${title}`}
        disabled={disabled || drills.length === 0}
      >
        <span>{title}</span>
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <Popover
        ref={popover}
        id={DRILL_POPOVER}
        label="Drills"
        className="drill-popover"
        onOpen={focusCurrent}
        onKeyDown={moveFocus}
      >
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
                      onClick={() => {
                        popover.current?.hidePopover();
                        onChoose(drill);
                      }}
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
