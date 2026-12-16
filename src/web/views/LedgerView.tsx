import { type MouseEvent, useEffect, useState } from "react";
import { formatSignedTrend, scoreToBand } from "../../shared/scoring";
import type {
  Accent,
  LedgerFamilyGroup,
  LedgerPhonemeRow,
  LedgerResponse,
  PhonemeExample,
  ReadingSummary,
} from "../../shared/types";
import { ApiError, getLedger } from "../api";
import { ScoreBar } from "../components/Scores";
import { readingPath } from "../hooks/useRoute";
import { formatDate, summarizePractice } from "../lib/format";
import { measuredScore, orderFamilies, splitExample } from "../lib/ledger";

interface LedgerViewProps {
  accent: Accent;
  isDemo: boolean;
  onNavigate: (path: string) => void;
  onDrill: (drillId: string) => void;
}

export function LedgerView({ accent, isDemo, onNavigate, onDrill }: LedgerViewProps) {
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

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

  return (
    <main className="ledger" tabIndex={-1} aria-busy={!ledger && !error}>
      <h1 className="ledger-title">Phoneme Ledger</h1>
      {error && (
        <div className="notice" role="alert" data-tone="error">
          <p>{error}</p>
          <button type="button" className="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {ledger && ledger.totalReadings === 0 && (
        <EmptyLedger isDemo={isDemo} onOpenStudio={() => onNavigate("/")} />
      )}
      {ledger && ledger.totalReadings > 0 && (
        <>
          <p className="ledger-summary">{summarizePractice(ledger)}</p>
          {orderFamilies(ledger.families).map((group) => (
            <FamilyTable key={group.family.id} group={group} accent={accent} onDrill={onDrill} />
          ))}
          <RecentReadings readings={ledger.recentReadings} onNavigate={onNavigate} />
        </>
      )}
    </main>
  );
}

function EmptyLedger({ isDemo, onOpenStudio }: { isDemo: boolean; onOpenStudio: () => void }) {
  return (
    <div className="ledger-empty">
      <p>Your weak sounds will be listed here after your first reading.</p>
      {isDemo && <p className="caption">Sample readings are not recorded in the ledger.</p>}
      <button type="button" className="button" onClick={onOpenStudio}>
        Go to the Studio
      </button>
    </div>
  );
}

interface FamilyTableProps {
  group: LedgerFamilyGroup;
  accent: Accent;
  onDrill: (drillId: string) => void;
}

function FamilyTable({ group: { family, rows }, accent, onDrill }: FamilyTableProps) {
  const headingId = `family-${family.id}`;
  return (
    <section className="ledger-family">
      <h2 id={headingId}>{family.name}</h2>
      <table className="sounds" aria-labelledby={headingId}>
        <colgroup>
          <col className="col-sound" />
          <col className="col-examples" />
          <col />
          <col className="col-score" />
          <col className="col-trend" />
          <col className="col-samples" />
          <col className="col-action" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Sound</th>
            <th scope="col" className="cell-examples">
              As in
            </th>
            <th scope="col" colSpan={2}>
              Score
            </th>
            <th scope="col" className="cell-number">
              Trend
            </th>
            <th scope="col" className="cell-number">
              Samples
            </th>
            <th scope="col">
              <span className="sr-only">Practice</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <SoundRow key={row.key} row={row} accent={accent} onDrill={onDrill} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

interface SoundRowProps {
  row: LedgerPhonemeRow;
  accent: Accent;
  onDrill: (drillId: string) => void;
}

function SoundRow({ row, accent, onDrill }: SoundRowProps) {
  const average = measuredScore(row);
  const score = average === null ? null : Math.round(average);
  const examples = <Examples examples={row.examples} accent={accent} />;

  return (
    <tr data-band={score === null ? undefined : scoreToBand(score)}>
      <th scope="row" className="cell-sound">
        <span className="ledger-phoneme">{row.symbol}</span>
        <span className="stacked-examples">{examples}</span>
      </th>
      <td className="cell-examples">{examples}</td>
      {score === null ? (
        <td className="cell-unscored" colSpan={2}>
          Not enough readings yet
        </td>
      ) : (
        <>
          <td className="cell-bar">
            <ScoreBar score={score} />
          </td>
          <td className="cell-score score">{score}</td>
        </>
      )}
      <td className="cell-trend cell-number score" data-label="Trend">
        {score !== null && row.trend !== null && formatSignedTrend(row.trend)}
      </td>
      <td className="cell-samples cell-number score" data-label="Samples">
        {row.sampleCount}
      </td>
      <td className="cell-action">
        <button
          type="button"
          className="button"
          aria-label={`Drill this sound: ${row.symbol}`}
          onClick={() => onDrill(row.recommendedDrillId)}
        >
          Drill this sound
        </button>
      </td>
    </tr>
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
            <strong>{spelling}</strong>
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
    <section className="ledger-family">
      <h2 id="recent-readings">Recent readings</h2>
      <table className="recent" aria-labelledby="recent-readings">
        <thead>
          <tr>
            <th scope="col" className="col-date">
              Date
            </th>
            <th scope="col">Title</th>
            <th scope="col" className="col-accent">
              Accent
            </th>
            <th scope="col" className="col-quartet">
              Accuracy
            </th>
            <th scope="col" className="col-quartet">
              Fluency
            </th>
            <th scope="col" className="col-completeness">
              Completeness
            </th>
            <th scope="col" className="col-quartet">
              Prosody
            </th>
          </tr>
        </thead>
        <tbody>
          {readings.map(({ id, createdAt, title, accent, scores }) => (
            <tr key={id}>
              <td className="cell-date">{formatDate(createdAt)}</td>
              <th scope="row" className="cell-title">
                <a
                  href={readingPath(id)}
                  lang={accent}
                  onClick={(event) => open(event, readingPath(id))}
                >
                  {title}
                </a>
              </th>
              <td className="cell-accent">{accent}</td>
              <QuartetCell label="Accuracy" score={scores.accuracy} />
              <QuartetCell label="Fluency" score={scores.fluency} />
              <QuartetCell label="Completeness" score={scores.completeness} />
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
    <td className="cell-quartet score" data-label={label}>
      {score === null ? <span className="unscored">Not scored</span> : Math.round(score)}
    </td>
  );
}
