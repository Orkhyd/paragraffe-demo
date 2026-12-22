import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from "react";
import type { WordAssessment } from "../../shared/types";
import { fitLevels, levelToHeight } from "../audio/levels";
import type { Player } from "../audio/player";
import type { Recorder } from "../audio/recorder";
import { hasAudio, wordAt } from "../audio/timeline";
import { REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import { formatClock } from "../lib/format";
import { isMarked } from "../lib/reading";
import { useStore } from "../lib/store";

const BAR_WIDTH = 3;
const BAR_STEP = 6;
const STRIP_FILL = 0.9;

export type WaveformMode = "recording" | "scoring" | "reviewing";

interface WaveformProps {
  mode: WaveformMode;
  peaks: readonly number[];
  recorder: Recorder;
  player: Player;
  words: readonly WordAssessment[];
}

interface Strip {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  color: (token: string) => string;
}

function prepareStrip(canvas: HTMLCanvasElement): Strip | null {
  const context = canvas.getContext("2d");
  if (!context) return null;
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const styles = getComputedStyle(canvas);
  return { context, width, height, color: (token) => styles.getPropertyValue(token) };
}

function countBars(width: number): number {
  return Math.max(1, Math.floor((width + BAR_STEP - BAR_WIDTH) / BAR_STEP));
}

function drawBar({ context, height }: Strip, left: number, level: number) {
  const barHeight = Math.max(BAR_WIDTH, levelToHeight(level) * height * STRIP_FILL);
  context.beginPath();
  context.roundRect(left, (height - barHeight) / 2, BAR_WIDTH, barHeight, BAR_WIDTH / 2);
  context.fill();
}

function drawRecording(strip: Strip, levels: readonly number[], fillsFromLeft: boolean) {
  const capacity = countBars(strip.width);
  strip.context.fillStyle = strip.color("--ink");
  if (fillsFromLeft) {
    const pageStart = Math.floor(Math.max(0, levels.length - 1) / capacity) * capacity;
    for (const [bar, level] of levels.slice(pageStart).entries()) {
      drawBar(strip, bar * BAR_STEP, level);
    }
    return;
  }
  const recent = levels.slice(-capacity);
  for (const [bar, level] of recent.entries()) {
    drawBar(strip, strip.width - BAR_WIDTH - (recent.length - 1 - bar) * BAR_STEP, level);
  }
}

function drawRecorded(
  strip: Strip,
  peaks: readonly number[],
  progress: number | null,
  marks: readonly (string | null)[],
) {
  const bars = fitLevels(peaks.length > 0 ? peaks : [0], countBars(strip.width));
  const rest = strip.color("--wave");
  for (const [bar, level] of bars.entries()) {
    strip.context.fillStyle = strip.color(marks[bar] ?? "") || rest;
    drawBar(strip, bar * BAR_STEP, level);
  }
  if (progress === null) return;
  const head = Math.min(strip.width - BAR_WIDTH, Math.max(0, progress * strip.width));
  strip.context.fillStyle = strip.color("--ink");
  strip.context.fillRect(head, 0, BAR_WIDTH, strip.height);
}

function colorsOfBars(
  words: readonly WordAssessment[],
  count: number,
  durationMs: number,
): (string | null)[] {
  const colors: (string | null)[] = Array(count).fill(null);
  if (durationMs <= 0) return colors;
  for (const word of words) {
    if (!isMarked(word) || !hasAudio(word)) continue;
    const first = Math.floor((word.offsetMs / durationMs) * count);
    const last = Math.ceil(((word.offsetMs + word.durationMs) / durationMs) * count);
    colors.fill(`--${word.mark}`, first, Math.max(first + 1, last));
  }
  return colors;
}

export function Waveform({ mode, peaks, recorder, player, words }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const strip = prepareStrip(canvas);
      if (!strip) return;
      if (mode === "recording") {
        drawRecording(strip, recorder.capture.get().levels, prefersReducedMotion);
      }
      if (mode === "scoring") drawRecorded(strip, peaks, null, []);
      if (mode === "reviewing") {
        const { positionMs, durationMs } = player.state.get();
        const marks = colorsOfBars(words, countBars(strip.width), durationMs);
        drawRecorded(strip, peaks, durationMs > 0 ? positionMs / durationMs : 0, marks);
      }
    };
    draw();
    const resizing = new ResizeObserver(draw);
    resizing.observe(canvas);
    const stopRecorder = mode === "recording" ? recorder.capture.subscribe(draw) : undefined;
    const stopPlayer = mode === "reviewing" ? player.state.subscribe(draw) : undefined;
    return () => {
      resizing.disconnect();
      stopRecorder?.();
      stopPlayer?.();
    };
  }, [mode, peaks, player, prefersReducedMotion, recorder, words]);

  const canvas = <canvas ref={canvasRef} className="waveform-canvas" />;
  return mode === "reviewing" ? (
    <PositionSlider player={player} words={words}>
      {canvas}
    </PositionSlider>
  ) : (
    <div className="waveform" data-live={mode}>
      {canvas}
    </div>
  );
}

interface PositionSliderProps {
  player: Player;
  words: readonly WordAssessment[];
  children: React.ReactNode;
}

function PositionSlider({ player, words, children }: PositionSliderProps) {
  const seconds = useStore(player.state, ({ positionMs }) => Math.floor(positionMs / 1000));
  const total = useStore(player.state, ({ durationMs }) => durationMs);
  const wordIndex = useStore(player.state, ({ positionMs }) => wordAt(words, positionMs));
  const word = wordIndex === null ? "" : `, ${words[wordIndex]?.word}`;

  const seekToPointer = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    player.seekToFraction((event.clientX - left) / width);
  };

  const seekByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => void> = {
      ArrowRight: () => player.stepWord(1),
      ArrowUp: () => player.stepWord(1),
      ArrowLeft: () => player.stepWord(-1),
      ArrowDown: () => player.stepWord(-1),
      Home: () => player.seek(0),
      End: () => player.seek(total),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };

  return (
    <div
      className="waveform"
      role="slider"
      tabIndex={0}
      aria-label="Position in the recording"
      aria-valuemin={0}
      aria-valuemax={Math.floor(total / 1000)}
      aria-valuenow={seconds}
      aria-valuetext={`${formatClock(seconds * 1000)} of ${formatClock(total)}${word}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekToPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekToPointer(event);
      }}
      onKeyDown={seekByKey}
    >
      {children}
    </div>
  );
}
