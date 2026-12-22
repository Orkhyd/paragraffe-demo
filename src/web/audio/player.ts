import type { WordAssessment } from "../../shared/types";
import { Store } from "../lib/store";
import { hasAudio, paddedSpan, stepByWord, wordAt, wordSpan } from "./timeline";
import { decodeWavPcm16, type PcmAudio } from "./wavEncoder";

export interface PlayerState {
  ready: boolean;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  wordIndex: number | null;
  isExcerpt: boolean;
}

interface Excerpt {
  returnMs: number;
  endMs: number;
}

interface PlaybackClock {
  startAt: number;
  startMs: number;
  stopMs: number;
}

const START_DELAY_SEC = 0.02;
const FADE_SEC = 0.012;
const MIN_PLAY_SEC = 0.005;

const EMPTY_STATE: PlayerState = {
  ready: false,
  playing: false,
  positionMs: 0,
  durationMs: 0,
  wordIndex: null,
  isExcerpt: false,
};

export class Player {
  readonly state = new Store<PlayerState>(EMPTY_STATE);
  #context: AudioContext | null = null;
  #pcm: PcmAudio | null = null;
  #buffer: AudioBuffer | null = null;
  #source: AudioBufferSourceNode | null = null;
  #playback: PlaybackClock | null = null;
  #words: readonly WordAssessment[] = [];
  #excerpt: Excerpt | null = null;
  #pendingLoad: Promise<void> = Promise.resolve();
  #loadId = 0;
  #playId = 0;
  #frame = 0;

  load(blob: Blob | null, durationMs: number) {
    this.#loadId += 1;
    const loadId = this.#loadId;
    this.#halt();
    this.#pcm = null;
    this.#buffer = null;
    if (!blob) {
      this.#pendingLoad = Promise.resolve();
      this.state.set(EMPTY_STATE);
      return;
    }
    this.state.set({ ...EMPTY_STATE, ready: true, durationMs });
    this.#pendingLoad = this.#decode(blob, loadId);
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
    void this.#play(positionMs >= durationMs - 20 ? 0 : positionMs, null);
  }

  pause() {
    if (!this.state.get().playing) return;
    this.#finish(this.#excerpt?.returnMs ?? this.#currentPositionMs());
  }

  selectWord(index: number) {
    const word = this.#words[index];
    const { ready, playing, durationMs } = this.state.get();
    if (!ready || !hasAudio(word)) return;
    if (playing && !this.#excerpt) {
      this.seek(word.offsetMs);
      return;
    }
    const span = wordSpan(this.#words, index, durationMs);
    if (!span) return;
    this.#excerpt = { returnMs: word.offsetMs, endMs: span.endMs };
    void this.#play(span.startMs, span.endMs);
  }

  playWord(index: number): Promise<void> {
    const word = this.#words[index];
    const { ready, durationMs } = this.state.get();
    if (!ready || !hasAudio(word)) return Promise.resolve();
    const { startMs, endMs } = paddedSpan(word, word, durationMs);
    this.#excerpt = { returnMs: word.offsetMs, endMs };
    void this.#play(startMs, endMs);
    return new Promise((resolve) => {
      const stop = this.state.subscribe(() => {
        if (this.state.get().playing) return;
        stop();
        resolve();
      });
    });
  }

  seek(positionMs: number) {
    const { ready, playing, durationMs } = this.state.get();
    if (!ready) return;
    this.#excerpt = null;
    const target = Math.max(0, Math.min(durationMs, positionMs));
    if (playing) {
      void this.#play(target, null);
      return;
    }
    this.#publish(target, false);
  }

  seekToFraction(fraction: number) {
    this.seek(fraction * this.state.get().durationMs);
  }

  stepWord(direction: 1 | -1) {
    const { positionMs, durationMs } = this.state.get();
    this.seek(stepByWord(this.#words, positionMs, direction, durationMs));
  }

  dispose() {
    this.#loadId += 1;
    this.#halt();
    this.#pcm = null;
    this.#buffer = null;
    if (this.#context) {
      void this.#context.close();
      this.#context = null;
    }
  }

  async #decode(blob: Blob, loadId: number) {
    try {
      const bytes = await blob.arrayBuffer();
      if (loadId !== this.#loadId) return;
      const pcm = decodeWavPcm16(bytes);
      if (!pcm) {
        this.state.set(EMPTY_STATE);
        return;
      }
      this.#pcm = pcm;
      this.#buffer = null;
      const actualMs = Math.round((pcm.samples.length / pcm.sampleRate) * 1000);
      if (actualMs > 0) {
        this.state.set({ ...this.state.get(), durationMs: actualMs });
      }
    } catch {
      if (loadId === this.#loadId) this.state.set(EMPTY_STATE);
    }
  }

  #ensureContext(): AudioContext | null {
    if (typeof AudioContext === "undefined") return null;
    this.#context ??= new AudioContext();
    return this.#context;
  }

  #ensureBuffer(context: AudioContext): AudioBuffer | null {
    if (this.#buffer) return this.#buffer;
    if (!this.#pcm) return null;
    const { samples, sampleRate } = this.#pcm;
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    this.#buffer = buffer;
    return buffer;
  }

  async #play(fromMs: number, endMs: number | null) {
    const playId = ++this.#playId;
    this.#stopSource();
    cancelAnimationFrame(this.#frame);
    this.#publish(fromMs, true);

    await this.#pendingLoad;
    if (playId !== this.#playId) return;

    const context = this.#ensureContext();
    if (!context) {
      this.#finish(this.#excerpt?.returnMs ?? fromMs);
      return;
    }
    try {
      if (context.state === "suspended") await context.resume();
    } catch {
      if (playId === this.#playId) this.#finish(this.#excerpt?.returnMs ?? fromMs);
      return;
    }
    if (playId !== this.#playId) return;

    const buffer = this.#ensureBuffer(context);
    if (!buffer) {
      this.#finish(this.#excerpt?.returnMs ?? fromMs);
      return;
    }

    const totalMs = buffer.duration * 1000;
    const startMs = Math.max(0, Math.min(totalMs, fromMs));
    const stopMs = endMs === null ? totalMs : Math.max(startMs, Math.min(totalMs, endMs));
    const playSec = (stopMs - startMs) / 1000;
    if (playSec <= MIN_PLAY_SEC) {
      this.#finish(this.#excerpt?.returnMs ?? stopMs);
      return;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    const startAt = context.currentTime + START_DELAY_SEC;
    const fadeSec = Math.min(FADE_SEC, playSec / 3);
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(1, startAt + fadeSec);
    gain.gain.setValueAtTime(1, startAt + playSec - fadeSec);
    gain.gain.linearRampToValueAtTime(0, startAt + playSec);

    source.connect(gain);
    gain.connect(context.destination);
    source.onended = () => {
      if (this.#source !== source) return;
      this.#finish(this.#excerpt?.returnMs ?? stopMs);
    };

    this.#source = source;
    this.#playback = { startAt, startMs, stopMs };
    source.start(startAt, startMs / 1000, playSec);
    this.#frame = requestAnimationFrame(this.#tick);
  }

  #currentPositionMs(): number {
    if (!this.#context || !this.#playback) return this.state.get().positionMs;
    const { startAt, startMs, stopMs } = this.#playback;
    const elapsedMs = Math.max(0, (this.#context.currentTime - startAt) * 1000);
    return Math.min(stopMs, startMs + elapsedMs);
  }

  #tick = () => {
    if (!this.state.get().playing || !this.#playback) return;
    const positionMs = this.#currentPositionMs();
    if (this.#excerpt && positionMs >= this.#excerpt.endMs) {
      this.#finish(this.#excerpt.returnMs);
      return;
    }
    this.#publish(positionMs, true);
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #stopSource() {
    const source = this.#source;
    this.#source = null;
    this.#playback = null;
    if (!source) return;
    source.onended = null;
    try {
      source.stop();
    } catch {}
    source.disconnect();
  }

  #halt() {
    this.#playId += 1;
    cancelAnimationFrame(this.#frame);
    this.#stopSource();
    this.#excerpt = null;
  }

  #finish(positionMs: number) {
    this.#halt();
    this.#publish(positionMs, false);
  }

  #publish(positionMs: number, playing: boolean) {
    const spoken = wordAt(this.#words, positionMs);
    this.state.set({
      ...this.state.get(),
      playing,
      positionMs,
      wordIndex: playing ? spoken : null,
      isExcerpt: playing && this.#excerpt !== null,
    });
  }
}
