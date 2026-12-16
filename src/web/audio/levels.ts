export const LEVEL_INTERVAL_MS = 50;
export const SILENCE_AFTER_MS = 4000;
const SILENCE_RMS = 0.005;
const FULL_SCALE_RMS = 0.3;

export function rootMeanSquare(
  samples: ArrayLike<number>,
  start = 0,
  end = samples.length,
): number {
  if (end <= start) return 0;
  let sum = 0;
  for (let index = start; index < end; index++) {
    const sample = samples[index] ?? 0;
    sum += sample * sample;
  }
  return Math.sqrt(sum / (end - start));
}

export function measureLevels(samples: Float32Array, sampleRate: number): number[] {
  const slice = Math.max(1, Math.round((sampleRate * LEVEL_INTERVAL_MS) / 1000));
  return Array.from({ length: Math.ceil(samples.length / slice) }, (_, index) =>
    rootMeanSquare(samples, index * slice, Math.min(samples.length, (index + 1) * slice)),
  );
}

export function fitLevels(levels: readonly number[], barCount: number): number[] {
  if (levels.length === 0 || barCount <= 0) return [];
  const levelsPerBar = levels.length / barCount;
  return Array.from({ length: barCount }, (_, bar) => {
    const start = bar * levelsPerBar;
    const end = start + levelsPerBar;
    if (levelsPerBar >= 1) {
      return rootMeanSquare(levels, Math.floor(start), Math.min(levels.length, Math.ceil(end)));
    }
    const centre = Math.max(0, (start + end) / 2 - 0.5);
    const before = Math.floor(centre);
    const after = Math.min(levels.length - 1, before + 1);
    const mix = centre - before;
    return (levels[before] ?? 0) * (1 - mix) + (levels[after] ?? 0) * mix;
  });
}

export function levelToHeight(level: number): number {
  return Math.min(1, Math.sqrt(level / FULL_SCALE_RMS));
}

export class SilenceDetector {
  #quietSinceMs = 0;

  update(level: number, elapsedMs: number): boolean {
    if (level >= SILENCE_RMS) this.#quietSinceMs = elapsedMs;
    return elapsedMs - this.#quietSinceMs >= SILENCE_AFTER_MS;
  }
}
