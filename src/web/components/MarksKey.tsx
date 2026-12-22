import type { Accent, WordMark } from "../../shared/types";

const KEY: readonly { mark: WordMark; word: string; meaning: string }[] = [
  { mark: "missed", word: "thought", meaning: "missed, a wrong sound" },
  { mark: "work", word: "ship", meaning: "needs work, one sound is off" },
  { mark: "omitted", word: "still", meaning: "omitted, not heard" },
  { mark: "added", word: "very", meaning: "added, not in the text" },
];

export function MarksKey({ accent, isOpen }: { accent: Accent; isOpen: boolean }) {
  const shown = isOpen ? KEY.slice(0, 2) : KEY;
  return (
    <section className="marks-key" aria-labelledby="marks-key">
      <h2 id="marks-key">Your marks will look like this</h2>
      <dl>
        {shown.map(({ mark, meaning, word }) => (
          <div key={mark}>
            <dt lang={accent}>
              <span className="word" data-mark={mark}>
                <span className="word-text">{word}</span>
              </span>
            </dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
