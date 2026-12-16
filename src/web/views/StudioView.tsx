import { useEffect, useRef, useState } from "react";
import { MAX_PARAGRAPH_WORDS } from "../../shared/scoring";
import type { ConfigResponse, Drill } from "../../shared/types";
import { Dock } from "../components/Dock";
import { MarginNotes } from "../components/MarginNotes";
import { NotesSheet } from "../components/NotesSheet";
import { focusWord, MarkedParagraph, PlainParagraph } from "../components/ReadingCanvas";
import { SourceBar } from "../components/SourceBar";
import { ONE_COLUMN, REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import type { Studio } from "../hooks/useStudio";
import { useStudioShortcuts } from "../hooks/useStudioShortcuts";
import { readPreference, writePreference } from "../lib/preferences";
import { type IpaDisplay, nextMarkedWord, normalizePastedText } from "../lib/reading";
import { OWN_TEXT_TITLE, type Source, sourceFromDrill, sourceFromText } from "../lib/studioState";

const LETTERS_KEY = "paragraffe.letter-shortcuts";

interface StudioViewProps {
  studio: Studio;
  config: ConfigResponse | null;
  drills: readonly Drill[];
  loadError: string | null;
  onRetryLoading: () => void;
  onChooseSource: (source: Source) => void;
  onRecord: () => void;
}

export function StudioView({
  studio,
  config,
  drills,
  loadError,
  onRetryLoading,
  onChooseSource,
  onRecord,
}: StudioViewProps) {
  const { state, reading, isBusy, recorder, player, actions } = studio;
  const { accent, fresh, phase, selected, source } = state;
  const isOneColumn = useMediaQuery(ONE_COLUMN);
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION);
  const [draft, setDraft] = useState<string | null>(null);
  const [ipaDisplay, setIpaDisplay] = useState<IpaDisplay>("marked");
  const [focus, setFocus] = useState<{ readingId: string; index: number } | null>(null);
  const [hasLetters, setHasLetters] = useState(() => readPreference(LETTERS_KEY) !== "off");

  const isEditing = draft !== null;
  const words = reading?.words ?? [];
  const selectedWord = selected === null ? null : (words[selected] ?? null);
  const focused = focus && focus.readingId === reading?.id ? focus.index : null;
  const tabStop = focused ?? selected ?? 0;
  const isDemo = reading?.isDemo ?? config?.engine === "demo";

  useEffect(() => {
    if (!isOneColumn || selected === null) return;
    document
      .querySelector(`[data-word-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion ? "auto" : "smooth" });
  }, [isOneColumn, prefersReducedMotion, selected]);

  const selectWord = (index: number) => {
    if (isOneColumn && index === selected) {
      actions.clearSelection();
      return;
    }
    actions.selectWord(index);
  };

  const closeNotes = () => {
    const index = selected;
    actions.clearSelection();
    if (index !== null) focusWord(index);
  };

  const pressRecord = () => {
    if (isEditing || !source) return;
    if (phase === "recording") void actions.stop();
    if (phase === "ready") onRecord();
  };

  const applyDraft = () => {
    const paragraph = normalizePastedText(draft ?? "");
    setDraft(null);
    if (paragraph !== "" && paragraph !== source?.paragraph) {
      onChooseSource(sourceFromText(paragraph));
    }
  };

  useStudioShortcuts({
    hasLetters,
    onRecord: pressRecord,
    onPlay: () => {
      if (phase === "ready") player.toggle();
    },
    onMarkedWord: (direction) => {
      const next = nextMarkedWord(words, focused ?? selected, direction);
      if (next !== null) focusWord(next);
    },
    onEscape: () => {
      if (selected !== null) closeNotes();
    },
  });

  return (
    <>
      <SourceBar
        source={source}
        drills={drills}
        accent={accent}
        isBusy={isBusy}
        onChooseDrill={(drill) => onChooseSource(sourceFromDrill(drill))}
        ipaDisplay={reading ? ipaDisplay : null}
        onIpaDisplayChange={setIpaDisplay}
        draft={draft}
        maxWords={config?.maxWords ?? MAX_PARAGRAPH_WORDS}
        onEdit={() => {
          player.pause();
          setDraft(source?.paragraph ?? "");
        }}
        onUseText={applyDraft}
        onCancelEdit={() => setDraft(null)}
      />
      <div className="banner">
        {isDemo && (
          <p className="notice" role="status" data-tone="demo">
            Sample scores. Add an Azure key to score your own voice.
          </p>
        )}
      </div>
      <main className="canvas" tabIndex={-1} aria-label="Paragraph">
        {loadError && !source && (
          <div className="notice" role="alert" data-tone="error">
            <p>{loadError}</p>
            <button type="button" className="button" onClick={onRetryLoading}>
              Try again
            </button>
          </div>
        )}
        {source && (
          <div className="reading" data-fresh={fresh || undefined}>
            <h1 className="reading-title" lang={accent}>
              {source.drillId && !isEditing ? source.title : OWN_TEXT_TITLE}
            </h1>
            {isEditing ? (
              <DraftField draft={draft} lang={accent} onChange={setDraft} />
            ) : reading ? (
              <MarkedParagraph
                key={reading.id}
                reading={reading}
                display={ipaDisplay}
                selected={selected}
                tabStop={tabStop}
                player={player}
                onSelect={selectWord}
                onFocusWord={(index) => setFocus({ readingId: reading.id, index })}
              />
            ) : (
              <PlainParagraph paragraph={source.paragraph} lang={accent} />
            )}
          </div>
        )}
      </main>
      <MarginNotes
        phase={phase}
        accent={accent}
        reading={reading}
        selectedWord={selectedWord}
        fresh={fresh}
        isOneColumn={isOneColumn}
        isDemo={isDemo}
        drills={drills}
        onDrill={(drill) => onChooseSource(sourceFromDrill(drill))}
        hasLetterShortcuts={hasLetters}
        onLetterShortcutsChange={(enabled) => {
          setHasLetters(enabled);
          writePreference(LETTERS_KEY, enabled ? "on" : "off");
        }}
      />
      <Dock
        state={state}
        words={words}
        recorder={recorder}
        player={player}
        canRecord={source !== null && !isEditing}
        onRecord={onRecord}
        onStop={() => void actions.stop()}
        onScoreAgain={actions.scoreAgain}
      >
        {isOneColumn && <NotesSheet word={selectedWord} accent={accent} onClose={closeNotes} />}
      </Dock>
    </>
  );
}

interface DraftFieldProps {
  draft: string;
  lang: string;
  onChange: (draft: string) => void;
}

function DraftField({ draft, lang, onChange }: DraftFieldProps) {
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);

  return (
    <div className="draft" data-text={`${draft} `}>
      <textarea
        ref={field}
        aria-label="Your paragraph"
        lang={lang}
        spellCheck={false}
        value={draft}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
