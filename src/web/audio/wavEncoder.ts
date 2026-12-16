export const TARGET_SAMPLE_RATE = 16000;
const HEADER_BYTES = 44;
const ZERO_CROSSINGS = 16;

export interface PcmAudio {
  samples: Float32Array;
  sampleRate: number;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

function buildKernel(fraction: number, cutoff: number, reach: number): Float64Array {
  const kernel = new Float64Array(reach * 2);
  let sum = 0;
  for (let tap = 0; tap < kernel.length; tap++) {
    const distance = tap - reach + 1 - fraction;
    const window = 0.5 + 0.5 * Math.cos((Math.PI * distance) / reach);
    const weight = Math.abs(distance) >= reach ? 0 : sinc(distance * cutoff) * window;
    kernel[tap] = weight;
    sum += weight;
  }
  return kernel.map((weight) => weight / sum);
}

export function resample(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  const sourceRate = Math.round(fromRate);
  if (sourceRate === toRate) return samples;

  const divisor = greatestCommonDivisor(sourceRate, toRate);
  const up = toRate / divisor;
  const down = sourceRate / divisor;
  const cutoff = Math.min(1, toRate / sourceRate);
  const reach = Math.ceil(ZERO_CROSSINGS / cutoff);
  const kernels = new Map<number, Float64Array>();
  const output = new Float32Array(Math.round((samples.length * toRate) / sourceRate));

  for (let index = 0; index < output.length; index++) {
    const scaled = index * down;
    const phase = scaled % up;
    let kernel = kernels.get(phase);
    if (!kernel) {
      kernel = buildKernel(phase / up, cutoff, reach);
      kernels.set(phase, kernel);
    }
    const start = Math.floor(scaled / up) - reach + 1;
    const firstTap = Math.max(0, -start);
    const lastTap = Math.min(kernel.length, samples.length - start);
    let value = 0;
    for (let tap = firstTap; tap < lastTap; tap++) {
      value += (samples[start + tap] ?? 0) * (kernel[tap] ?? 0);
    }
    output[index] = value;
  }
  return output;
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let index = 0; index < text.length; index++) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

export function encodeWavPcm16(samples: Float32Array, sampleRate: number): Blob {
  const pcm = resample(samples, sampleRate, TARGET_SAMPLE_RATE);
  const dataBytes = pcm.length * 2;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  for (let index = 0; index < pcm.length; index++) {
    const sample = Math.max(-1, Math.min(1, pcm[index] ?? 0));
    view.setInt16(HEADER_BYTES + index * 2, Math.round(sample * 0x7fff), true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function decodeWavPcm16(buffer: ArrayBuffer): PcmAudio | null {
  const view = new DataView(buffer);
  if (view.byteLength < HEADER_BYTES || view.getUint32(0) !== 0x52494646) return null;

  let sampleRate = 0;
  let channels = 1;
  let offset = 12;
  while (offset + 8 <= view.byteLength) {
    const chunkId = view.getUint32(offset);
    const chunkBytes = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (chunkId === 0x666d7420 && body + 16 <= view.byteLength) {
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      if (channels < 1 || view.getUint16(body + 14, true) !== 16) return null;
    }
    if (chunkId === 0x64617461 && sampleRate > 0) {
      const frameBytes = channels * 2;
      const available = Math.min(chunkBytes, view.byteLength - body);
      const samples = new Float32Array(Math.floor(available / frameBytes));
      for (let index = 0; index < samples.length; index++) {
        samples[index] = view.getInt16(body + index * frameBytes, true) / 0x8000;
      }
      return { samples, sampleRate };
    }
    offset = body + chunkBytes + (chunkBytes % 2);
  }
  return null;
}
