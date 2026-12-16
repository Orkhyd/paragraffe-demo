import { Pause, Play } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { WordAssessment } from "../../shared/types";
import type { Player } from "../audio/player";
import type { MicrophoneProblem, Recorder } from "../audio/recorder";
import { formatClock, pluralize } from "../lib/format";
import { useStore } from "../lib/store";
import type { StudioState } from "../lib/studioState";
import { Waveform, type WaveformMode } from "./Waveform";

const PROMPT_DELAY_MS = 300;

const MICROPHONE_MESSAGES: Record<MicrophoneProblem, string> = {
  blocked: "The microphone is blocked. Allow it in your browser's address bar, then press Record.",
  missing: "No microphone was found. Connect one, then press Record.",
  insecure: "The microphone needs a secure page. Open Paragraffe over HTTPS or on localhost.",
  empty: "Nothing was recorded. Press Record and read again.",
  failed: "The microphone could not start. Close other apps that use it, then press Record.",
};

interface DockProps {
  state: StudioState;
  words: readonly WordAssessment[];
  recorder: Recorder;
  player: Player;
  canRecord: boolean;
  onRecord: () => void;
  onStop: () => void;
  onScoreAgain: () => void;
  children?: ReactNode;
}

export function Dock({
  state,
  words,
  recorder,
  player,
  canRecord,
  onRecord,
  onStop,
  onScoreAgain,
  children,
}: DockProps) {
  const { phase, recording } = state;
  const isReady = useStore(player.state, ({ ready }) => ready);
  const isPlaying = useStore(player.state, ({ playing }) => playing);
  const isSilent = useStore(recorder.capture, ({ silent }) => silent) && phase === "recording";
  const isWaitingForMicrophone = useDelayed(phase === "requesting", PROMPT_DELAY_MS);
  const canPlay = isReady && phase === "ready";

  return (
    <section className="dock" aria-label="Recorder">
      {children}
      <DockNotice state={state} onScoreAgain={onScoreAgain} />
      <RecordButton
        state={state}
        canRecord={canRecord}
        onPress={phase === "recording" ? onStop : onRecord}
      />
      <button
        type="button"
        className="button play-button"
        disabled={!canPlay}
        onClick={() => player.toggle()}
      >
        {isPlaying ? (
          <Pause size={16} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Play size={16} strokeWidth={1.75} aria-hidden="true" />
        )}
        {isPlaying ? "Pause" : "Play"}
      </button>
      {isWaitingForMicrophone ? (
        <p className="dock-message" role="status">
          Allow the microphone to start.
        </p>
      ) : (
        <Waveform
          mode={waveformMode(state)}
          peaks={recording?.peaks ?? []}
          recorder={recorder}
          player={player}
          words={words}
        />
      )}
      <p className="silence" role="status" data-shown={isSilent || undefined}>
        {isSilent && "No sound is reaching the microphone."}
      </p>
      <Timer state={state} recorder={recorder} player={player} />
    </section>
  );
}

function useDelayed(isActive: boolean, delay: number): boolean {
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    if (!isActive) return;
    const timer = window.setTimeout(() => setIsLate(true), delay);
    return () => {
      window.clearTimeout(timer);
      setIsLate(false);
    };
  }, [isActive, delay]);
  return isActive && isLate;
}

function waveformMode({ phase, recording }: StudioState): WaveformMode {
  if (phase === "recording") return "recording";
  if (!recording) return "idle";
  return phase === "scoring" ? "scoring" : "reviewing";
}

interface RecordButtonProps {
  state: StudioState;
  canRecord: boolean;
  onPress: () => void;
}

function RecordButton({
  state: { phase, recording, reading },
  canRecord,
  onPress,
}: RecordButtonProps) {
  const labels = {
    record: <span className="record-dot">Record</span>,
    stop: <span className="stop-square">Stop</span>,
    scoring: <span>Scoring…</span>,
    again: <span className="record-dot">Record again</span>,
  };
  const idleLabel = recording || reading ? "again" : "record";
  const current = phase === "recording" ? "stop" : phase === "scoring" ? "scoring" : idleLabel;
  const isWaiting = phase === "scoring" || phase === "requesting";

  return (
    <button
      type="button"
      className="button button-primary record-button"
      aria-busy={isWaiting || undefined}
      aria-disabled={isWaiting || undefined}
      disabled={!canRecord}
      onClick={() => {
        if (!isWaiting) onPress();
      }}
    >
      {Object.entries(labels).map(([name, label]) => (
        <span key={name} className="record-label" aria-hidden={name !== current}>
          {label}
        </span>
      ))}
    </button>
  );
}

interface TimerProps {
  state: StudioState;
  recorder: Recorder;
  player: Player;
}

function Timer({ state: { phase, recording }, recorder, player }: TimerProps) {
  const elapsed = useStore(recorder.capture, ({ elapsedMs }) => formatClock(elapsedMs));
  const position = useStore(player.state, ({ positionMs }) => formatClock(positionMs));
  if (phase === "recording") return <p className="timer">{elapsed}</p>;
  if (!recording) return <p className="timer">0:00</p>;
  return (
    <p className="timer">
      {position}/{formatClock(recording.durationMs)}
    </p>
  );
}

interface DockNoticeProps {
  state: StudioState;
  onScoreAgain: () => void;
}

function DockNotice({ state, onScoreAgain }: DockNoticeProps) {
  const { accent, phase, problem, reading, recording } = state;
  if (phase !== "ready") return null;

  if (problem?.kind === "microphone") {
    return <Notice isError>{MICROPHONE_MESSAGES[problem.reason]}</Notice>;
  }
  if (problem?.kind === "opening") return <Notice isError>{problem.message}</Notice>;
  if (problem?.kind === "scoring") {
    const canScoreAgain = problem.retryable && recording !== null;
    return (
      <Notice isError action={canScoreAgain ? "Score again" : null} onAction={onScoreAgain}>
        {problem.message}
        {canScoreAgain && " Your recording is kept."}
      </Notice>
    );
  }
  if (problem?.kind === "speech") {
    const { heardWords, totalWords } = problem.heard;
    return (
      <Notice>
        Only {heardWords} of {pluralize(totalWords, "word")} {heardWords === 1 ? "was" : "were"}{" "}
        heard. Read the whole paragraph to get scores.
      </Notice>
    );
  }
  if (reading && reading.accent !== accent) {
    return (
      <Notice action={recording ? `Score again as ${accent}` : null} onAction={onScoreAgain}>
        This reading was scored as {reading.accent}.
        {!recording && ` Record it again to score it as ${accent}.`}
      </Notice>
    );
  }
  return null;
}

interface NoticeProps {
  children: ReactNode;
  isError?: boolean;
  action?: string | null;
  onAction?: () => void;
}

function Notice({ children, isError = false, action = null, onAction }: NoticeProps) {
  return (
    <div
      className="notice dock-notice"
      role={isError ? "alert" : "status"}
      data-tone={isError ? "error" : undefined}
    >
      <p>{children}</p>
      {action && (
        <button type="button" className="button" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}
