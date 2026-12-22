import { useEffect, useReducer, useRef, useState } from "react";
import { isAccent } from "../../shared/scoring";
import type { Accent, ReadingResult } from "../../shared/types";
import { ApiError, getAudio, getReading, submitReading } from "../api";
import { measureLevels } from "../audio/levels";
import { Player } from "../audio/player";
import { MicrophoneError, Recorder, type Recording } from "../audio/recorder";
import { decodeWavPcm16 } from "../audio/wavEncoder";
import { readPreference, writePreference } from "../lib/preferences";
import { announceScores, isMarked } from "../lib/reading";
import { createStudioState, type Source, studioReducer, visibleReading } from "../lib/studioState";

const ACCENT_KEY = "paragraffe.accent";
const PEN_DURATION_MS = 1000;

function savedAccent(): Accent | null {
  const saved = readPreference(ACCENT_KEY);
  return isAccent(saved) ? saved : null;
}

async function loadRecording({ audioUrl, durationMs }: ReadingResult): Promise<Recording | null> {
  if (!audioUrl) return null;
  const wavBlob = await getAudio(audioUrl);
  const audio = decodeWavPcm16(await wavBlob.arrayBuffer());
  if (!audio) return { wavBlob, durationMs, peaks: [] };
  return {
    wavBlob,
    durationMs: Math.round((audio.samples.length / audio.sampleRate) * 1000),
    peaks: measureLevels(audio.samples, audio.sampleRate),
  };
}

export function useStudio() {
  const [state, dispatch] = useReducer(studioReducer, null, () =>
    createStudioState(savedAccent() ?? "en-US"),
  );
  const [recorder] = useState(() => new Recorder());
  const [player] = useState(() => new Player());
  const [announcement, setAnnouncement] = useState("");
  const [isEngineDown, setIsEngineDown] = useState(false);
  const operation = useRef(0);

  const { accent, fresh, phase, reading, recording, source } = state;
  const visible = visibleReading(state);
  const words = visible?.words;

  useEffect(() => {
    player.load(recording?.wavBlob ?? null, recording?.durationMs ?? 0);
  }, [player, recording]);

  useEffect(() => {
    player.setWords(words ?? []);
  }, [player, words]);

  useEffect(
    () =>
      player.state.subscribe(() => {
        const { isExcerpt, playing, wordIndex } = player.state.get();
        if (!playing || isExcerpt || wordIndex === null) return;
        const spoken = words?.[wordIndex];
        if (spoken && isMarked(spoken)) dispatch({ type: "word-selected", index: wordIndex });
      }),
    [player, words],
  );

  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(() => dispatch({ type: "marks-settled" }), PEN_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  useEffect(
    () => () => {
      recorder.cancel();
      player.dispose();
    },
    [recorder, player],
  );

  const beginOperation = () => {
    operation.current += 1;
    const id = operation.current;
    return () => operation.current === id;
  };

  const score = async (kept: Recording, target: Source) => {
    const isCurrent = beginOperation();
    setAnnouncement("");
    dispatch({ type: "scoring-started" });
    try {
      const result = await submitReading({
        mode: target.mode,
        audio: kept.wavBlob,
        paragraph: target.mode === "open" ? "" : target.paragraph,
        accent,
        drillId: target.mode === "open" ? null : target.drillId,
        title: target.mode === "open" ? "" : target.title,
        durationMs: kept.durationMs,
      });
      if (!isCurrent()) return;
      setIsEngineDown(false);
      dispatch({ type: "scored", reading: result });
      if (!result.tooLittleSpeech) setAnnouncement(announceScores(result));
    } catch (error) {
      if (!isCurrent()) return;
      const failure = error instanceof ApiError ? error : new ApiError(0, "Scoring failed.", true);
      const isEngineFailure = failure.status === 502;
      if (isEngineFailure) setIsEngineDown(true);
      dispatch({
        type: "failed",
        problem: {
          kind: "scoring",
          message: isEngineFailure ? "Azure didn't answer." : failure.message,
          retryable: failure.retryable,
        },
      });
    }
  };

  const stop = async () => {
    const target = source;
    const stopping = recorder.stop();
    dispatch({ type: "scoring-started" });
    const kept = await stopping;
    if (!kept || !target) {
      dispatch({ type: "failed", problem: { kind: "microphone", reason: "empty" } });
      return;
    }
    dispatch({ type: "recording-kept", recording: kept });
    await score(kept, target);
  };
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  });

  const record = async () => {
    if (!source) return;
    player.pause();
    beginOperation();
    dispatch({ type: "microphone-requested" });
    try {
      const started = await recorder.start(() => void stopRef.current());
      if (started) dispatch({ type: "capture-started" });
    } catch (error) {
      const reason = error instanceof MicrophoneError ? error.problem : "failed";
      dispatch({ type: "failed", problem: { kind: "microphone", reason } });
    }
  };

  const chooseSource = (next: Source) => {
    beginOperation();
    setAnnouncement("");
    dispatch({ type: "source-chosen", source: next });
  };

  const chooseAccent = (next: Accent) => {
    writePreference(ACCENT_KEY, next);
    player.pause();
    dispatch({ type: "accent-chosen", accent: next });
  };

  const applyDefaultAccent = (next: Accent) => {
    if (!savedAccent() && !reading) dispatch({ type: "accent-chosen", accent: next });
  };

  const openReading = async (id: string) => {
    if (visible?.id === id) return;
    const isCurrent = beginOperation();
    recorder.cancel();
    setAnnouncement("");
    try {
      const opened = await getReading(id);
      if (!isCurrent()) return;
      dispatch({ type: "reading-opened", reading: opened });
      const kept = await loadRecording(opened);
      if (kept && isCurrent()) dispatch({ type: "recording-kept", recording: kept });
    } catch (error) {
      if (!isCurrent()) return;
      const message = error instanceof ApiError ? error.message : "This reading can't be opened.";
      dispatch({ type: "failed", problem: { kind: "opening", message } });
    }
  };

  const selectWord = (index: number) => {
    dispatch({ type: "word-selected", index });
    player.selectWord(index);
  };

  return {
    state,
    reading: visible,
    isBusy: phase !== "ready",
    recorder,
    player,
    announcement,
    isEngineDown,
    actions: {
      record,
      stop,
      scoreAgain: () => {
        if (recording && source) void score(recording, source);
      },
      chooseSource,
      offerSource: (offered: Source) => dispatch({ type: "source-offered", source: offered }),
      chooseAccent,
      applyDefaultAccent,
      openReading,
      selectWord,
      openNote: (index: number) => dispatch({ type: "word-selected", index }),
      clearSelection: () => dispatch({ type: "word-selected", index: null }),
      cancelCapture: () => {
        recorder.cancel();
        dispatch({ type: "capture-ended" });
      },
    },
  };
}

export type Studio = ReturnType<typeof useStudio>;
