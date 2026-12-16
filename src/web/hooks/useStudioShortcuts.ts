import { useEffect, useEffectEvent } from "react";

const TEXT_FIELDS = "input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable]";

interface StudioShortcuts {
  hasLetters: boolean;
  onRecord: () => void;
  onPlay: () => void;
  onMarkedWord: (direction: 1 | -1) => void;
  onEscape: () => void;
}

export function useStudioShortcuts({
  hasLetters,
  onRecord,
  onPlay,
  onMarkedWord,
  onEscape,
}: StudioShortcuts) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const isModified = event.ctrlKey || event.metaKey || event.altKey;
    if (event.defaultPrevented || event.isComposing || event.repeat || isModified) return;
    if (target?.closest(TEXT_FIELDS) || document.querySelector("[popover]:popover-open")) return;

    if (event.key === "Escape") {
      onEscape();
      return;
    }
    if (!hasLetters) return;
    switch (event.key.toLowerCase()) {
      case "r":
        onRecord();
        break;
      case "p":
        onPlay();
        break;
      case "n":
        onMarkedWord(event.shiftKey ? -1 : 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
