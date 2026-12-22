import type { CSSProperties } from "react";
import { scoreToBand } from "../../shared/scoring";
import type { Accent, ReadingResult, ReadingScores } from "../../shared/types";

const QUARTET = [
  { key: "accuracy", label: "Accuracy" },
  { key: "fluency", label: "Fluency" },
  { key: "completeness", label: "Completeness" },
  { key: "prosody", label: "Prosody" },
] as const;

export function ScoreBar({ score }: { score: number }) {
  return (
    <span className="score-bar" aria-hidden="true" style={{ "--score": score } as CSSProperties}>
      <span />
    </span>
  );
}

function reasonUnscored(key: keyof ReadingScores, accent: Accent): string {
  if (key === "prosody" && accent === "en-GB") return "Not scored for British English";
  if (key === "completeness") return "Not scored without a text";
  return "Not scored";
}

export function Results({ reading }: { reading: ReadingResult }) {
  const { accent, editorNote, isDemo, scores } = reading;
  return (
    <section className="results" aria-label={isDemo ? "Sample reading" : "This reading"}>
      <dl className="quartet">
        {QUARTET.map(({ key, label }) => {
          const raw = scores[key];
          const score = raw === null ? null : Math.round(raw);
          return (
            <div key={key} data-band={score === null ? undefined : scoreToBand(score)}>
              <dt>{label}</dt>
              {score === null ? (
                <dd className="unscored">{reasonUnscored(key, accent)}</dd>
              ) : (
                <dd>
                  <span className="score">{score}</span>
                  <ScoreBar score={score} />
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      {editorNote && (
        <div className="editor-note">
          <h2>Editor's note</h2>
          <p>{editorNote}</p>
          <p className="caption">Written by an AI model</p>
        </div>
      )}
    </section>
  );
}
