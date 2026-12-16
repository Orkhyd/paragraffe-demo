import type { CSSProperties } from "react";
import { scoreToBand } from "../../shared/scoring";
import type { Accent, PhonemeAssessment, ReadingScores } from "../../shared/types";

const QUARTET = [
  { key: "accuracy", label: "Accuracy" },
  { key: "fluency", label: "Fluency" },
  { key: "completeness", label: "Completeness" },
  { key: "prosody", label: "Prosody" },
] as const;

export function ScoreBar({ score }: { score: number | null }) {
  return (
    <div
      className="score-bar"
      aria-hidden="true"
      style={{ "--score": score ?? 0 } as CSSProperties}
    >
      {score !== null && <span />}
    </div>
  );
}

interface QuartetProps {
  scores: ReadingScores | null;
  accent: Accent;
}

export function Quartet({ scores, accent }: QuartetProps) {
  return (
    <ul>
      {QUARTET.map(({ key, label }) => {
        const raw = scores?.[key] ?? null;
        const score = raw === null ? null : Math.round(raw);
        const isUnscored = scores !== null && score === null;
        return (
          <li
            key={key}
            className="score-row"
            data-band={score === null ? undefined : scoreToBand(score)}
          >
            <span>{label}</span>
            {isUnscored ? (
              <span className="unscored">
                {accent === "en-GB" ? "Not scored for en-GB" : "Not scored"}
              </span>
            ) : (
              <>
                <ScoreBar score={score} />
                <span className="score">{score}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface PhonemeRowsProps {
  phonemes: readonly PhonemeAssessment[];
  accent: Accent;
}

export function PhonemeRows({ phonemes, accent }: PhonemeRowsProps) {
  const hasHeardColumn = accent === "en-US";
  const rows = phonemes.map((phoneme, position) => ({ ...phoneme, position }));
  return (
    <ul>
      {rows.map(({ symbol, heard, position, score: raw }) => {
        const score = Math.round(raw);
        return (
          <li
            key={position}
            className="score-row phoneme-row"
            data-band={scoreToBand(score)}
            data-heard={hasHeardColumn || undefined}
          >
            <span className="phoneme">{symbol}</span>
            <ScoreBar score={score} />
            <span className="score">{score}</span>
            {hasHeardColumn && (
              <span className="heard">
                {heard && heard !== symbol && (
                  <>
                    heard <span className="ipa">{heard}</span>
                  </>
                )}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
