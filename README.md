# Paragraffe

An editorial reading studio that scores full English paragraphs read aloud and writes the marks directly onto the text, tailored for native French speakers. Live demo: https://paragraffe-demo.orkhyd.com

## What it does

- **The Marked Proof:** the paragraph stays in the same place and typeface before, during and after reading; wavy, solid, dashed and bracketed marks appear inline with interlinear IPA glosses underneath flagged words.
- **French-speaker trap coaching:** covers the seven core French-to-English traps (`/θ/ & /ð/`, initial `/h/`, `/ɪ/ vs /iː/`, word stress, `-ed` endings, English `/ɹ/`, and dark `/ɫ/`) with concrete mouth, tongue and breath notes.
- **Two target accents:** General American (`en-US`) and British English (`en-GB`), with honest reporting when the engine does not score prosody or heard phonemes.
- **Phoneme Ledger:** tracks practice streak, weak sounds with rolling trend deltas across trap families, and past readings you can reopen in the Studio.

## How the demo works

The entire backend runs in your browser on SQLite WASM (`sql.js`) with a 27,000-word English phonetic lexicon and deterministic pronunciation engine. Eight sample readings are pre-seeded so you can explore the Marked Proof and Phoneme Ledger immediately, or record your own voice and paste custom paragraphs. Everything stays in your browser; the Reset button in the banner restores the initial sample readings.

## Run locally

```
bun install
bun run demo:build     # static site in dist-demo/
```

Serve `dist-demo/` with any static server. For the full Bun server with Azure AI Speech pronunciation assessment, run `bun run dev`.

## License

MIT, see `LICENSE`.
