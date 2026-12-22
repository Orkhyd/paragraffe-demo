# Paragraffe

Read an English paragraph aloud, see which words went wrong, and watch what your mouth should have done. Made for native French speakers. Live demo: https://paragraffe-demo.orkhyd.com

## What it does

- **The mouth in the margin:** the paragraph stays in place, the words that went wrong are marked on it, and the open word gets a moving drawing of the tongue, lips, breath and voice beside it.
- **Stress as beats:** word stress and `-ed` endings are drawn as one block per syllable, the strong one tall.
- **French-speaker trap coaching:** covers the seven core French-to-English traps (`/θ/ & /ð/`, initial `/h/`, `/ɪ/ vs /iː/`, word stress, `-ed` endings, English `/ɹ/`, and dark `/ɫ/`) with concrete mouth, tongue and breath notes.
- **Two target accents:** General American (`en-US`) and British English (`en-GB`), with honest reporting when the engine does not score prosody or heard phonemes.
- **Phoneme Ledger:** tracks practice streak, weak sounds with rolling trend deltas across trap families, and past readings you can reopen in the Studio.

## How the demo works

The entire backend runs in your browser on SQLite WASM (`sql.js`) with a 27,000-word English phonetic lexicon and deterministic pronunciation engine. Eight sample readings are pre-seeded so you can explore the marks and the Phoneme Ledger immediately, or record your own voice and paste custom paragraphs. Everything stays in your browser; the Reset button in the banner restores the initial sample readings.

## Run locally

```
bun install
bun run demo:build     # static site in dist-demo/
```

Serve `dist-demo/` with any static server. For the full Bun server with Azure AI Speech pronunciation assessment, run `bun run dev`.

## License

MIT, see `LICENSE`.
