import type { ReactNode } from "react";

interface NotesSheetProps {
  label: string;
  mark?: string;
  children: ReactNode;
}

export function NotesSheet({ label, mark, children }: NotesSheetProps) {
  return (
    <aside className="margin notes-sheet" aria-label={label}>
      <div className="note" data-open data-mark={mark}>
        {children}
      </div>
    </aside>
  );
}
