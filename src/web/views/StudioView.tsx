import { type ReactNode, useEffect, useRef, useState } from "react";
import { MAX_PARAGRAPH_WORDS } from "../../shared/scoring";
import type { ConfigResponse, Drill } from "../../shared/types";
import { BeforeYouRead } from "../components/BeforeYouRead";
import { Dock, DraftDock } from "../components/Dock";
import { ClearReading, MarginNotes } from "../components/MarginNotes";
import { MarksKey } from "../components/MarksKey";
import { NotesSheet } from "../components/NotesSheet";
import { PageFoot } from "../components/PageFoot";
import { focusWord, MarkedParagraph, PlainParagraph } from "../components/ReadingCanvas";
import { Results } from "../components/Scores";
import { SourceBar } from "../components/SourceBar";
import { WordNotes } from "../components/WordNotes";
import { ONE_COLUMN, REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import type { Studio } from "../hooks/useStudio";
import { useStudioShortcuts } from "../hooks/useStudioShortcuts";
import { readPreference, writePreference } from "../lib/preferences";
import { isMarked, nextMarkedWord, normalizePastedText } from "../lib/reading";
import {
  type Source,
  sourceForOpenReading,
  sourceFromDrill,
  sourceFromText,
} from "../lib/studioState";

const LETTERS_KEY = "paragraffe.letters";
const IPA_KEY = "paragraffe.ipa";

interface StudioViewProps {
  masthead: ReactNode;
  studio: Studio;
  config: ConfigResponse | null;
  drills: readonly Drill[];
  loadError: string | null;
  onRetryLoading: () => void;
  onChooseSource: (source: Source) => void;
  onRecord: () => void;
}

export function StudioView({
  masthead,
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
  const page = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ readingId: string; index: number } | null>(null);
  const [hasIpa, setHasIpa] = useState(() => readPreference(IPA_KEY) === "on");
  const [hasLetters, setHasLetters] = useState(() => readPreference(LETTERS_KEY) !== "off");

  const isEditing = draft !== null;
  const words = reading?.words ?? [];
  const focused = focus && focus.readingId === reading?.id ? focus.index : null;
  const tabStop = focused ?? selected ?? 0;
  const isDemo = reading?.isDemo ?? config?.engine === "demo";
  const drill = drills.find(({ id }) => id === source?.drillId);
  const hasMarks = words.some(isMarked);

  const sourceKey = `${source?.mode}:${source?.drillId}:${source?.title}`;
  useEffect(() => {
    if (sourceKey) page.current?.scrollTo({ top: 0 });
  }, [sourceKey]);

  useEffect(() => {
    if (selected === null) return;
    page.current?.querySelector(`[data-word-index="${selected}"]`)?.scrollIntoView({
      block: isOneColumn ? "center" : "nearest",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [isOneColumn, prefersReducedMotion, selected]);

  const selectWord = (index: number) => {
    if (index === selected && !hasRecordingOf(index)) actions.clearSelection();
    else actions.selectWord(index);
  };

  const hasRecordingOf = (index: number) =>
    player.state.get().ready && words[index]?.offsetMs !== null;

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
    if (paragraph !== "" && (source?.mode === "open" || paragraph !== source?.paragraph)) {
      onChooseSource(sourceFromText(paragraph));
    }
  };

  const stepNote = (direction: 1 | -1) => {
    const next = nextMarkedWord(words, selected, direction);
    if (next !== null) actions.openNote(next);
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

  const beforeYouRead = source && !isEditing && (
    <BeforeYouRead
      key={sourceKey}
      accent={accent}
      phase={phase}
      isOpenReading={source.mode === "open"}
      family={drill?.trapFamily ?? null}
      targetSounds={drill?.targetSounds ?? []}
    />
  );
  const chooseDrill = (chosen: Drill) => onChooseSource(sourceFromDrill(chosen));

  return (
    <>
      <div ref={page} className="page">
        {masthead}
        <main className="canvas" tabIndex={-1} aria-label="Text">
          {loadError && !source && (
            <div className="notice" role="alert" data-tone="error">
              <p>{loadError}</p>
              <button type="button" className="button" onClick={onRetryLoading}>
                Try again
              </button>
            </div>
          )}
          {source && (
            <>
              <SourceBar
                source={source}
                reading={reading}
                drills={drills}
                accent={accent}
                isBusy={isBusy}
                isEditing={isEditing}
                hasIpa={hasIpa}
                sampleNotice={
                  isDemo && (
                    <span className="sample">
                      Sample scores. Add an Azure key to score your own voice.
                    </span>
                  )
                }
                onChooseDrill={chooseDrill}
                onChooseOpen={() => onChooseSource(sourceForOpenReading())}
                onEdit={() => {
                  player.pause();
                  setDraft(reading?.paragraph ?? source.paragraph);
                }}
                onIpaChange={(shown) => {
                  setHasIpa(shown);
                  writePreference(IPA_KEY, shown ? "on" : "off");
                }}
              />
              <div
                className="reading"
                data-fresh={fresh || undefined}
                data-ipa={(hasIpa && reading !== null) || undefined}
              >
                {isEditing ? (
                  <DraftField draft={draft} lang={accent} onChange={setDraft} />
                ) : reading ? (
                  <MarkedParagraph
                    key={reading.id}
                    reading={reading}
                    hasIpa={hasIpa}
                    selected={selected}
                    tabStop={tabStop}
                    player={player}
                    onSelect={selectWord}
                    onFocusWord={(index) => setFocus({ readingId: reading.id, index })}
                  />
                ) : source.mode === "open" && source.paragraph === "" ? (
                  <p className="open-prompt">What you say will be written here.</p>
                ) : (
                  <PlainParagraph paragraph={source.paragraph} lang={accent} />
                )}
              </div>
              {reading && !isEditing && <Results reading={reading} />}
              {!reading && !isEditing && phase === "ready" && (
                <MarksKey accent={accent} isOpen={source.mode === "open"} />
              )}
              {isOneColumn && !reading && phase !== "recording" && beforeYouRead}
              {isOneColumn && reading && !hasMarks && (
                <aside className="margin" aria-label="Notes">
                  <ClearReading reading={reading} drills={drills} onDrill={chooseDrill} />
                </aside>
              )}
              <PageFoot
                engine={config?.engine ?? null}
                astraConfigured={config?.astraConfigured ?? false}
                isEngineDown={studio.isEngineDown}
                hasLetterShortcuts={hasLetters}
                onLetterShortcutsChange={(enabled) => {
                  setHasLetters(enabled);
                  writePreference(LETTERS_KEY, enabled ? "on" : "off");
                }}
              />
            </>
          )}
        </main>
      </div>
      {isOneColumn ? (
        reading &&
        !isEditing &&
        selected !== null && (
          <NotesSheet key={selected} label="Note on the open word" mark={words[selected]?.mark}>
            <WordNotes
              words={words}
              index={selected}
              accent={reading.accent}
              player={player}
              onClose={closeNotes}
            />
          </NotesSheet>
        )
      ) : reading && !isEditing ? (
        <MarginNotes
          reading={reading}
          selected={selected}
          player={player}
          drills={drills}
          onSelect={actions.selectWord}
          onDrill={chooseDrill}
        />
      ) : (
        beforeYouRead || <aside className="margin" aria-hidden="true" />
      )}
      {isEditing ? (
        <DraftDock
          draft={draft}
          maxWords={config?.maxWords ?? MAX_PARAGRAPH_WORDS}
          onUseText={applyDraft}
          onCancel={() => setDraft(null)}
        />
      ) : (
        <Dock
          state={state}
          words={words}
          recorder={recorder}
          player={player}
          canRecord={source !== null}
          onRecord={onRecord}
          onStop={() => void actions.stop()}
          onScoreAgain={actions.scoreAgain}
          onStepNote={isOneColumn && phase === "ready" && hasMarks ? stepNote : null}
        />
      )}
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
        aria-label="Your text"
        lang={lang}
        spellCheck={false}
        value={draft}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
