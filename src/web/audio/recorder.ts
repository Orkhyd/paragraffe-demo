import { Store } from "../lib/store";
import { LEVEL_INTERVAL_MS, measureLevels, rootMeanSquare, SilenceDetector } from "./levels";
import { encodeWavPcm16 } from "./wavEncoder";

const PROCESSOR_NAME = "paragraffe-capture";
const PROCESSOR_SOURCE = `
registerProcessor("${PROCESSOR_NAME}", class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(2048);
    this.length = 0;
    this.port.onmessage = () => {
      this.flush();
      this.port.postMessage(null);
    };
  }
  flush() {
    if (this.length > 0) this.port.postMessage(this.buffer.slice(0, this.length));
    this.length = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      if (this.length + channel.length > this.buffer.length) this.flush();
      this.buffer.set(channel, this.length);
      this.length += channel.length;
    }
    return true;
  }
});
`;
const FLUSH_TIMEOUT_MS = 500;
const FIRST_AUDIO_TIMEOUT_MS = 3000;

export interface Recording {
  wavBlob: Blob;
  durationMs: number;
  peaks: number[];
}

export interface CaptureState {
  levels: number[];
  elapsedMs: number;
  silent: boolean;
}

export type MicrophoneProblem = "blocked" | "missing" | "insecure" | "failed" | "empty";

export class MicrophoneError extends Error {
  constructor(readonly problem: MicrophoneProblem) {
    super(`Microphone ${problem}`);
  }
}

interface Session {
  context: AudioContext;
  stream: MediaStream;
  node: AudioWorkletNode;
  analyser: AnalyserNode;
  chunks: Float32Array[];
  firstAudio: Promise<void>;
  timer: number;
}

const EMPTY_CAPTURE: CaptureState = { levels: [], elapsedMs: 0, silent: false };

function toMicrophoneError(error: unknown): MicrophoneError {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return new MicrophoneError("blocked");
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return new MicrophoneError("missing");
  }
  return new MicrophoneError("failed");
}

function releaseStream(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) {
    track.onended = null;
    track.stop();
  }
}

function joinChunks(chunks: readonly Float32Array[]): Float32Array {
  const samples = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
  }
  return samples;
}

async function loadProcessor(context: AudioContext) {
  const url = URL.createObjectURL(new Blob([PROCESSOR_SOURCE], { type: "text/javascript" }));
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class Recorder {
  readonly capture = new Store<CaptureState>(EMPTY_CAPTURE);
  #session: Session | null = null;
  #attempt = 0;

  async start(onInterrupted: () => void): Promise<boolean> {
    this.cancel();
    const attempt = this.#attempt;
    if (!window.isSecureContext || !navigator.mediaDevices) throw new MicrophoneError("insecure");

    const context = new AudioContext();
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      await loadProcessor(context);
      await context.resume();
      if (attempt !== this.#attempt) {
        releaseStream(stream);
        await context.close();
        return false;
      }
      const session = this.#connect(context, stream, onInterrupted);
      this.#session = session;
      await session.firstAudio;
      if (session !== this.#session) return false;
      this.#measure(session);
      return true;
    } catch (error) {
      releaseStream(stream);
      await context.close();
      if (attempt !== this.#attempt) return false;
      throw toMicrophoneError(error);
    }
  }

  async stop(): Promise<Recording | null> {
    const session = this.#session;
    if (!session) return null;
    this.#session = null;
    window.clearInterval(session.timer);
    await this.#drain(session);

    const { sampleRate } = session.context;
    releaseStream(session.stream);
    await session.context.close();

    const samples = joinChunks(session.chunks);
    if (samples.length === 0) return null;
    return {
      wavBlob: encodeWavPcm16(samples, sampleRate),
      durationMs: Math.round((samples.length / sampleRate) * 1000),
      peaks: measureLevels(samples, sampleRate),
    };
  }

  cancel() {
    this.#attempt += 1;
    const session = this.#session;
    if (!session) return;
    this.#session = null;
    window.clearInterval(session.timer);
    releaseStream(session.stream);
    void session.context.close();
  }

  #connect(context: AudioContext, stream: MediaStream, onInterrupted: () => void): Session {
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    const node = new AudioWorkletNode(context, PROCESSOR_NAME, {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    const chunks: Float32Array[] = [];
    const firstAudio = new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, FIRST_AUDIO_TIMEOUT_MS);
      node.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
        if (!data) return;
        chunks.push(data);
        window.clearTimeout(timeout);
        resolve();
      };
    });
    source.connect(analyser);
    source.connect(node);
    node.connect(context.destination);

    const track = stream.getAudioTracks()[0];
    if (track) track.onended = onInterrupted;
    return { context, stream, node, analyser, chunks, firstAudio, timer: 0 };
  }

  #measure(session: Session) {
    const { analyser, context } = session;
    const timeDomain = new Float32Array(analyser.fftSize);
    const silence = new SilenceDetector();
    const startedAt = context.currentTime;
    this.capture.set(EMPTY_CAPTURE);
    session.timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(timeDomain);
      const level = rootMeanSquare(timeDomain);
      const elapsedMs = (context.currentTime - startedAt) * 1000;
      this.capture.set({
        levels: [...this.capture.get().levels, level],
        elapsedMs,
        silent: silence.update(level, elapsedMs),
      });
    }, LEVEL_INTERVAL_MS);
  }

  #drain({ node, chunks }: Session): Promise<void> {
    return new Promise((done) => {
      const timeout = window.setTimeout(done, FLUSH_TIMEOUT_MS);
      node.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
        if (data) {
          chunks.push(data);
          return;
        }
        window.clearTimeout(timeout);
        done();
      };
      node.port.postMessage("flush");
    });
  }
}
