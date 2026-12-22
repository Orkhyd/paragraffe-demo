import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { getTrapFamilyMeta, MIN_LEDGER_SAMPLES, scoreToBand } from "../../shared/scoring";
import type {
  Accent,
  LedgerPhonemeRow,
  LedgerResponse,
  PhonemeExample,
  ReadingSummary,
} from "../../shared/types";
import { ApiError, getLedger } from "../api";
import { TargetNote } from "../components/BeforeYouRead";
import { NotesSheet } from "../components/NotesSheet";
import { ScoreBar } from "../components/Scores";
import { ONE_COLUMN, useMediaQuery } from "../hooks/useMediaQuery";
import { readingPath } from "../hooks/useRoute";
import { formatDate, summarizePractice } from "../lib/format";
import {
  describeRecord,
  describeTrend,
  measuredScore,
  orderSounds,
  STRESS_MARK,
  splitExample,
} from "../lib/ledger";
import { lessonForTarget } from "../lib/lesson";

interface LedgerViewProps {
  masthead: ReactNode;
  accent: Accent;
  isDemo: boolean;
  onNavigate: (path: string) => void;
  onDrill: (drillId: string) => void;
}

export function LedgerView({ masthead, accent, isDemo, onNavigate, onDrill }: LedgerViewProps) {
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const isOneColumn = useMediaQuery(ONE_COLUMN);

  useEffect(() => {
    let isCurrent = attempt >= 0;
    getLedger().then(
      (response) => {
        if (isCurrent) setLedger(response);
      },
      (failure: unknown) => {
        const message = failure instanceof ApiError ? failure.message : "The ledger can't be read.";
        if (isCurrent) setError(message);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  const retry = () => {
    setError(null);
    setAttempt((count) => count + 1);
  };

  const hasReadings = ledger !== null && ledger.totalReadings > 0;
  const rows = hasReadings ? orderSounds(ledger.families) : [];
  const open = rows.find(({ key }) => key === chosen) ?? (isOneColumn ? undefined : rows[0]);
  const note = open && (
    <SoundNote
      key={open.key}
      row={open}
      accent={accent}
      onDrill={() => onDrill(open.recommendedDrillId)}
      onClose={isOneColumn ? () => setChosen(null) : undefined}
    />
  );

  return (
    <>
      <div className="page">
        {masthead}
        <main className="canvas ledger" tabIndex={-1} aria-busy={!ledger && !error}>
          <h1 className="reading-title">Phoneme Ledger</h1>
          {error && (
            <div className="notice" role="alert" data-tone="error">
              <p>{error}</p>
              <button type="button" className="button" onClick={retry}>
                Try again
              </button>
            </div>
          )}
          {ledger && !hasReadings && (
            <EmptyLedger isDemo={isDemo} onOpenStudio={() => onNavigate("/")} />
          )}
          {hasReadings && (
            <>
              <p className="summary">{summarizePractice(ledger)}</p>
              <SoundTable rows={rows} accent={accent} open={open?.key ?? null} onOpen={setChosen} />
              <RecentReadings readings={ledger.recentReadings} onNavigate={onNavigate} />
            </>
          )}
        </main>
      </div>
      {isOneColumn ? (
        note && (
          <NotesSheet
            key={open.key}
            label={`How to say ${open.symbol === STRESS_MARK ? "word stress" : open.symbol}`}
          >
            {note}
          </NotesSheet>
        )
      ) : (
        <aside className="margin" aria-label="The open sound">
          {note}
        </aside>
      )}
    </>
  );
}

function EmptyLedger({ isDemo, onOpenStudio }: { isDemo: boolean; onOpenStudio: () => void }) {
  return (
    <div className="ledger-empty">
      <p className="summary">Your weak sounds will be listed here after your first reading.</p>
      {isDemo && <p className="caption">Sample readings are not recorded in the ledger.</p>}
      <button type="button" className="button button-primary" onClick={onOpenStudio}>
        Go to the Studio
      </button>
    </div>
  );
}

interface SoundNoteProps {
  row: LedgerPhonemeRow;
  accent: Accent;
  onDrill: () => void;
  onClose?: () => void;
}

function SoundNote({ row, accent, onDrill, onClose }: SoundNoteProps) {
  const target = lessonForTarget(row.symbol, row.trapFamily);
  if (!target) return null;
  return (
    <TargetNote target={target} accent={accent} foot={describeRecord(row)} onClose={onClose}>
      <button
        type="button"
        className="coral-button"
        aria-label={`Drill it: ${getTrapFamilyMeta(row.trapFamily).name}, ${row.symbol}`}
        onClick={onDrill}
      >
        Drill it
      </button>
    </TargetNote>
  );
}

interface SoundTableProps {
  rows: readonly LedgerPhonemeRow[];
  accent: Accent;
  open: string | null;
  onOpen: (key: string) => void;
}

function SoundTable({ rows, accent, open, onOpen }: SoundTableProps) {
  return (
    <table className="sounds">
      <caption className="sr-only">Your sounds, the weakest first</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Sound</th>
          <th scope="col">Family and examples</th>
          <th scope="col">Score</th>
          <th scope="col">Trend</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <SoundRow
            key={row.key}
            row={row}
            accent={accent}
            isOpen={row.key === open}
            onOpen={() => onOpen(row.key)}
          />
        ))}
      </tbody>
    </table>
  );
}

interface SoundRowProps {
  row: LedgerPhonemeRow;
  accent: Accent;
  isOpen: boolean;
  onOpen: () => void;
}

function SoundRow({ row, accent, isOpen, onOpen }: SoundRowProps) {
  const average = measuredScore(row);
  const score = average === null ? null : Math.round(average);
  return (
    <tr data-band={score === null ? undefined : scoreToBand(score)} data-open={isOpen || undefined}>
      <th scope="row">
        <button type="button" className="sound-button ipa" aria-pressed={isOpen} onClick={onOpen}>
          {row.symbol === STRESS_MARK ? <StressIcon /> : row.symbol}
        </button>
      </th>
      <td className="cell-family">
        <strong>{getTrapFamilyMeta(row.trapFamily).name}</strong>
        <Examples examples={row.examples} accent={accent} />
      </td>
      <td className="cell-score">
        {score === null ? (
          <span className="unscored">
            {row.sampleCount} of {MIN_LEDGER_SAMPLES} samples needed
          </span>
        ) : (
          <>
            <span className="score">{score}</span>
            <ScoreBar score={score} />
          </>
        )}
      </td>
      <td className="cell-trend">{score !== null && describeTrend(row)}</td>
    </tr>
  );
}

function StressIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor" role="img">
      <title>Word stress</title>
      <rect x="2" y="17" width="9" height="11" rx="3" />
      <rect x="14" y="3" width="14" height="25" rx="4" />
    </svg>
  );
}

function Examples({ examples, accent }: { examples: readonly PhonemeExample[]; accent: Accent }) {
  return (
    <span className="examples">
      {examples.slice(0, 2).map((example) => {
        const [before, spelling, after] = splitExample(example);
        return (
          <span key={example.word} lang={accent}>
            {before}
            <b>{spelling}</b>
            {after}
          </span>
        );
      })}
    </span>
  );
}

interface RecentReadingsProps {
  readings: readonly ReadingSummary[];
  onNavigate: (path: string) => void;
}

function RecentReadings({ readings, onNavigate }: RecentReadingsProps) {
  const open = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onNavigate(path);
  };

  if (readings.length === 0) return null;
  return (
    <section className="recent">
      <h2 id="recent-readings">Recent readings</h2>
      <table aria-labelledby="recent-readings">
        <thead>
          <tr>
            <th scope="col">Text</th>
            <th scope="col">Accuracy</th>
            <th scope="col">Fluency</th>
            <th scope="col">Complete</th>
            <th scope="col">Prosody</th>
          </tr>
        </thead>
        <tbody>
          {readings.map(({ id, createdAt, title, accent, scores }) => (
            <tr key={id}>
              <th scope="row">
                <a
                  href={readingPath(id)}
                  lang={accent}
                  onClick={(event) => open(event, readingPath(id))}
                >
                  {title}
                </a>
                <span className="reading-date">
                  {formatDate(createdAt)}, {accent === "en-GB" ? "British" : "American"}
                </span>
              </th>
              <QuartetCell label="Accuracy" score={scores.accuracy} />
              <QuartetCell label="Fluency" score={scores.fluency} />
              <QuartetCell label="Complete" score={scores.completeness} />
              <QuartetCell label="Prosody" score={scores.prosody} />
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function QuartetCell({ label, score }: { label: string; score: number | null }) {
  return (
    <td data-label={label}>
      {score === null ? (
        <span className="unscored">
          <span aria-hidden="true">–</span>
          <span className="sr-only">Not scored</span>
        </span>
      ) : (
        Math.round(score)
      )}
    </td>
  );
}
