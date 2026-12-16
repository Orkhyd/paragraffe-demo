export const SAMPLE_RATE = 16_000;
const HEADER_BYTES = 44;
const FRAME_SAMPLES = SAMPLE_RATE / 50;
const MIN_WINDOW_SECONDS = 18;
const MAX_WINDOW_SECONDS = 28;
const LEAD_IN_SAMPLES = SAMPLE_RATE / 5;

export interface SampleRange {
  start: number;
  end: number;
}

interface WavFormat {
  encoding: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
}

function readFormat(view: DataView, offset: number): WavFormat {
  const declared = view.getUint16(offset, true);
  const isExtensible = declared === 0xfffe && offset + 26 <= view.byteLength;
  return {
    encoding: isExtensible ? view.getUint16(offset + 24, true) : declared,
    channels: view.getUint16(offset + 2, true),
    sampleRate: view.getUint32(offset + 4, true),
    bitsPerSample: view.getUint16(offset + 14, true),
  };
}

function toMono16k(view: DataView, start: number, size: number, format: WavFormat): Int16Array {
  const isFloat = format.encoding === 3;
  const bytes = format.bitsPerSample / 8;
  const frameSize = bytes * format.channels;
  const frameCount = Math.floor(size / frameSize);
  const readFrame = (frame: number) => {
    let sum = 0;
    for (let channel = 0; channel < format.channels; channel++) {
      const position = start + frame * frameSize + channel * bytes;
      sum += isFloat ? view.getFloat32(position, true) * 32767 : view.getInt16(position, true);
    }
    return sum / format.channels;
  };
  const ratio = format.sampleRate / SAMPLE_RATE;
  return Int16Array.from({ length: Math.floor(frameCount / ratio) }, (_, index) => {
    const from = Math.floor(index * ratio);
    const to = Math.min(frameCount, Math.max(from + 1, Math.floor((index + 1) * ratio)));
    let sum = 0;
    for (let frame = from; frame < to; frame++) sum += readFrame(frame);
    return Math.max(-32768, Math.min(32767, Math.round(sum / (to - from))));
  });
}

export function decodeWav(bytes: Uint8Array): Int16Array | null {
  if (bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;

  let format: WavFormat | null = null;
  for (let offset = 12; offset + 8 <= bytes.byteLength; ) {
    const name = tag(offset);
    const start = offset + 8;
    const size = Math.min(view.getUint32(offset + 4, true), bytes.byteLength - start);
    if (name === "fmt " && size >= 16) format = readFormat(view, start);
    if (name === "data") {
      if (!format || format.channels < 1 || format.sampleRate < 8000) return null;
      const isPcm16 = format.encoding === 1 && format.bitsPerSample === 16;
      const isFloat32 = format.encoding === 3 && format.bitsPerSample === 32;
      return isPcm16 || isFloat32 ? toMono16k(view, start, size, format) : null;
    }
    offset = start + size + (size % 2);
  }
  return null;
}

export function encodeWav(samples: Int16Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER_BYTES + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const writeTag = (offset: number, tag: string) =>
    bytes.set(new TextEncoder().encode(tag), offset);
  writeTag(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  writeTag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (const [index, sample] of samples.entries()) {
    view.setInt16(HEADER_BYTES + index * 2, sample, true);
  }
  return bytes;
}

export function samplesToMs(samples: number): number {
  return Math.round((samples / SAMPLE_RATE) * 1000);
}

function frameLevels(samples: Int16Array, { start, end }: SampleRange): number[] {
  const levels: number[] = [];
  for (let from = start; from < end; from += FRAME_SAMPLES) {
    const to = Math.min(end, from + FRAME_SAMPLES);
    let energy = 0;
    for (let index = from; index < to; index++) energy += (samples[index] ?? 0) ** 2;
    levels.push(Math.sqrt(energy / (to - from)));
  }
  return levels;
}

export function speechThreshold(samples: Int16Array): number {
  const levels = frameLevels(samples, { start: 0, end: samples.length });
  const peak = levels.reduce((highest, level) => Math.max(highest, level), 0);
  return Math.max(80, peak * 0.1);
}

export function trimToSpeech(
  samples: Int16Array,
  range: SampleRange,
  threshold: number,
): SampleRange | null {
  const levels = frameLevels(samples, range);
  const isSpeech = (level: number) => level >= threshold;
  const first = levels.findIndex(isSpeech);
  const last = levels.findLastIndex(isSpeech);
  if (last - first < 5) return null;
  return {
    start: Math.max(range.start, range.start + first * FRAME_SAMPLES - LEAD_IN_SAMPLES),
    end: Math.min(range.end, range.start + (last + 1) * FRAME_SAMPLES + LEAD_IN_SAMPLES),
  };
}

function quietestCut(samples: Int16Array, range: SampleRange): number {
  const levels = frameLevels(samples, range);
  const span = 10;
  let best = range.end;
  let lowest = Number.POSITIVE_INFINITY;
  for (let index = 0; index + span <= levels.length; index++) {
    const total = levels.slice(index, index + span).reduce((sum, level) => sum + level, 0);
    if (total <= lowest) {
      lowest = total;
      best = range.start + (index + span / 2) * FRAME_SAMPLES;
    }
  }
  return best;
}

export function splitAtPauses(samples: Int16Array): SampleRange[] {
  const ranges: SampleRange[] = [];
  let start = 0;
  while (samples.length - start > MAX_WINDOW_SECONDS * SAMPLE_RATE) {
    const end = quietestCut(samples, {
      start: start + MIN_WINDOW_SECONDS * SAMPLE_RATE,
      end: start + MAX_WINDOW_SECONDS * SAMPLE_RATE,
    });
    ranges.push({ start, end });
    start = end;
  }
  ranges.push({ start, end: samples.length });
  return ranges;
}
