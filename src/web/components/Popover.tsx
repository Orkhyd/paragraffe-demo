import type { CSSProperties, KeyboardEvent, ReactNode, Ref } from "react";
import { useEffect, useState } from "react";

interface PopoverProps {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  onOpen?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}

interface Anchor {
  left: number;
  top: number;
  pageTop: number;
}

const GAP = 4;

export function Popover({
  id,
  label,
  className = "",
  children,
  ref,
  onOpen,
  onKeyDown,
}: PopoverProps) {
  const [anchor, setAnchor] = useState<Anchor>({ left: 0, top: 0, pageTop: 0 });

  useEffect(() => {
    const closeWhenPageMoves = ({ target }: Event) => {
      const panel = document.getElementById(id);
      if (!panel?.matches(":popover-open")) return;
      if (target instanceof Node && panel.contains(target)) return;
      panel.hidePopover();
    };
    document.addEventListener("scroll", closeWhenPageMoves, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", closeWhenPageMoves, { capture: true });
  }, [id]);

  const measure = () => {
    const trigger = document.querySelector(`[popovertarget="${id}"]`);
    const box = trigger?.getBoundingClientRect();
    if (!box) return;
    const top = box.bottom + GAP;
    setAnchor({ left: box.left, top, pageTop: top + window.scrollY });
  };

  return (
    <div
      ref={ref}
      id={id}
      popover="auto"
      role="dialog"
      aria-label={label}
      className={`popover ${className}`}
      style={
        {
          "--anchor-left": `${anchor.left}px`,
          "--anchor-top": `${anchor.top}px`,
          "--anchor-page-top": `${anchor.pageTop}px`,
        } as CSSProperties
      }
      onBeforeToggle={(event) => {
        if (event.newState === "open") measure();
      }}
      onToggle={(event) => {
        if (event.newState === "open") onOpen?.();
      }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}
