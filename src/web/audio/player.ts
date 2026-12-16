import type { WordAssessment } from "../../shared/types";
import { Store } from "../lib/store";
import { hasAudio, stepByWord, wordAt, wordSpan } from "./timeline";

export interface PlayerState {
  ready: boolean;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  wordIndex: number | null;
}

interface Excerpt {
  wordIndex: number;
  returnMs: number;
  endMs: number;
}

const EMPTY_STATE: PlayerState = {
  ready: false,
  playing: false,
  positionMs: 0,
  durationMs: 0,
  wordIndex: null,
};

export class Player {
  readonly state = new Store<PlayerState>(EMPTY_STATE);
  #audio = new Audio();
  #url: string | null = null;
  #words: readonly WordAssessment[] = [];
  #excerpt: Excerpt | null = null;
  #frame = 0;

  constructor() {
    this.#audio.preload = "auto";
    this.#audio.addEventListener("ended", () => {
      this.#finish(this.#excerpt?.returnMs ?? this.state.get().durationMs);
    });
  }

  load(blob: Blob | null, durationMs: number) {
    this.#halt();
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = blob ? URL.createObjectURL(blob) : null;
    if (this.#url) {
      this.#audio.src = this.#url;
    } else {
      this.#audio.removeAttribute("src");
      this.#audio.load();
    }
    this.state.set({ ...EMPTY_STATE, ready: blob !== null, durationMs });
  }

  setWords(words: readonly WordAssessment[]) {
    this.#words = words;
  }

  toggle() {
    const { ready, playing, positionMs, durationMs } = this.state.get();
    if (!ready) return;
    if (playing) {
      this.pause();
      return;
    }
    this.#excerpt = null;
    this.#play(positionMs >= durationMs - 20 ? 0 : positionMs);
  }

  pause() {
    if (!this.state.get().playing) return;
    this.#finish(this.#excerpt?.returnMs ?? this.#audio.currentTime * 1000);
  }

  selectWord(index: number) {
    const word = this.#words[index];
    const { ready, playing, durationMs } = this.state.get();
    if (!ready || !hasAudio(word)) return;
    if (playing && !this.#excerpt) {
      this.seek(word.offsetMs);
      return;
    }
    const { startMs, endMs } = wordSpan(word, durationMs);
    this.#excerpt = { wordIndex: index, returnMs: word.offsetMs, endMs };
    this.#play(startMs);
  }

  seek(positionMs: number) {
    const { ready, playing, durationMs } = this.state.get();
    if (!ready) return;
    this.#excerpt = null;
    const target = Math.max(0, Math.min(durationMs, positionMs));
    this.#audio.currentTime = target / 1000;
    this.#publish(target, playing);
  }

  seekToFraction(fraction: number) {
    this.seek(fraction * this.state.get().durationMs);
  }

  stepWord(direction: 1 | -1) {
    const { positionMs, durationMs } = this.state.get();
    this.seek(stepByWord(this.#words, positionMs, direction, durationMs));
  }

  #play(fromMs: number) {
    cancelAnimationFrame(this.#frame);
    this.#audio.currentTime = fromMs / 1000;
    this.#publish(fromMs, true);
    this.#audio.play().then(
      () => {
        cancelAnimationFrame(this.#frame);
        this.#frame = requestAnimationFrame(this.#tick);
      },
      () => {
        if (this.state.get().playing && this.#audio.paused) this.#finish(fromMs);
      },
    );
  }

  #tick = () => {
    if (!this.state.get().playing) return;
    const positionMs = this.#audio.currentTime * 1000;
    if (this.#excerpt && positionMs >= this.#excerpt.endMs) {
      this.#finish(this.#excerpt.returnMs);
      return;
    }
    this.#publish(positionMs, true);
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #halt() {
    cancelAnimationFrame(this.#frame);
    this.#audio.pause();
    this.#excerpt = null;
  }

  #finish(positionMs: number) {
    this.#halt();
    this.#audio.currentTime = positionMs / 1000;
    this.#publish(positionMs, false);
  }

  #publish(positionMs: number, playing: boolean) {
    const spoken = this.#excerpt?.wordIndex ?? wordAt(this.#words, positionMs);
    this.state.set({
      ...this.state.get(),
      playing,
      positionMs,
      wordIndex: playing ? spoken : null,
    });
  }
}
