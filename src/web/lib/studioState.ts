import type {
  Accent,
  Drill,
  ReadingMode,
  ReadingResult,
  TooLittleSpeechInfo,
} from "../../shared/types";
import type { MicrophoneProblem, Recording } from "../audio/recorder";
import { titleFromText, weakestWord } from "./reading";

export interface Source {
  mode: ReadingMode;
  drillId: string | null;
  title: string;
  paragraph: string;
}

export type Phase = "ready" | "requesting" | "recording" | "scoring";

export type Problem =
  | { kind: "microphone"; reason: MicrophoneProblem }
  | { kind: "scoring"; message: string; retryable: boolean }
  | { kind: "speech"; heard: TooLittleSpeechInfo }
  | { kind: "opening"; message: string };

export interface StudioState {
  accent: Accent;
  source: Source | null;
  phase: Phase;
  recording: Recording | null;
  reading: ReadingResult | null;
  selected: number | null;
  fresh: boolean;
  problem: Problem | null;
}

export type StudioAction =
  | { type: "source-chosen"; source: Source }
  | { type: "source-offered"; source: Source }
  | { type: "accent-chosen"; accent: Accent }
  | { type: "microphone-requested" }
  | { type: "capture-started" }
  | { type: "capture-ended" }
  | { type: "recording-kept"; recording: Recording }
  | { type: "scoring-started" }
  | { type: "scored"; reading: ReadingResult }
  | { type: "failed"; problem: Problem }
  | { type: "reading-opened"; reading: ReadingResult }
  | { type: "word-selected"; index: number | null }
  | { type: "marks-settled" };

export const OWN_TEXT_TITLE = "Your own text";
export const OPEN_READING_TITLE = "Open reading";

export function createStudioState(accent: Accent): StudioState {
  return {
    accent,
    source: null,
    phase: "ready",
    recording: null,
    reading: null,
    selected: null,
    fresh: false,
    problem: null,
  };
}

export function sourceFromDrill({ id, title, paragraph }: Drill): Source {
  return { mode: "scripted", drillId: id, title, paragraph };
}

export function sourceFromText(paragraph: string): Source {
  return { mode: "scripted", drillId: null, title: titleFromText(paragraph), paragraph };
}

export function sourceForOpenReading(): Source {
  return { mode: "open", drillId: null, title: OPEN_READING_TITLE, paragraph: "" };
}

export function visibleReading({ accent, phase, reading }: StudioState): ReadingResult | null {
  return phase !== "scoring" && reading?.accent === accent ? reading : null;
}

function firstSelection(reading: ReadingResult | null, accent: Accent): number | null {
  return reading?.accent === accent ? weakestWord(reading.words) : null;
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "source-chosen":
      return { ...createStudioState(state.accent), source: action.source };
    case "source-offered":
      return state.source ? state : { ...state, source: action.source };
    case "accent-chosen":
      return {
        ...state,
        accent: action.accent,
        fresh: false,
        selected: firstSelection(state.reading, action.accent),
      };
    case "microphone-requested":
      return { ...state, phase: "requesting", problem: null };
    case "capture-started":
      return {
        ...state,
        source:
          state.source?.mode === "open"
            ? { ...state.source, paragraph: "", title: OPEN_READING_TITLE }
            : state.source,
        phase: "recording",
        recording: null,
        reading: null,
        selected: null,
        fresh: false,
      };
    case "capture-ended":
      return { ...state, phase: "ready" };
    case "recording-kept":
      return { ...state, recording: action.recording };
    case "scoring-started":
      return { ...state, phase: "scoring", problem: null, selected: null, fresh: false };
    case "scored": {
      const { reading } = action;
      if (reading.tooLittleSpeech) {
        return {
          ...state,
          phase: "ready",
          reading: null,
          problem: { kind: "speech", heard: reading.tooLittleSpeech },
        };
      }
      return {
        ...state,
        source:
          reading.mode === "open"
            ? {
                mode: "open",
                drillId: null,
                title: OPEN_READING_TITLE,
                paragraph: reading.paragraph,
              }
            : state.source,
        phase: "ready",
        reading,
        fresh: true,
        selected: firstSelection(reading, state.accent),
      };
    }
    case "failed":
      return { ...state, phase: "ready", problem: action.problem };
    case "reading-opened": {
      const { reading } = action;
      const { mode, drillId, title, paragraph, accent } = reading;
      return {
        ...createStudioState(accent),
        source: { mode, drillId, title, paragraph },
        reading,
        selected: firstSelection(reading, accent),
      };
    }
    case "word-selected":
      return state.selected === action.index ? state : { ...state, selected: action.index };
    case "marks-settled":
      return { ...state, fresh: false };
  }
}
