import { useEffect, useRef, useState } from "react";
import { REDUCED_MOTION, useMediaQuery } from "../hooks/useMediaQuery";
import {
  blendMouths,
  drawMouth,
  type MouthPosition,
  soundShape,
  tongueOutline,
} from "../lib/mouth";

const MOVE_MS = 520;
const HOLD_MS = 260;

function easeOut(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

function useMovingMouth(symbol: string): MouthPosition | null {
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION);
  const shape = soundShape(symbol);
  const [mouth, setMouth] = useState(shape?.end ?? null);
  const latest = useRef(mouth);

  useEffect(() => {
    const target = soundShape(symbol);
    if (!target) return;
    const show = (next: MouthPosition) => {
      latest.current = next;
      setMouth(next);
    };
    if (prefersReducedMotion || !latest.current) {
      show(target.end);
      return;
    }
    const steps = target.start ? [target.start, target.end] : [target.end];
    let from = latest.current;
    let step = 0;
    let startedAt = performance.now();
    let frame = 0;
    const move = (now: number) => {
      const goal = steps[step];
      if (!goal) return;
      const progress = Math.min(1, Math.max(0, now - startedAt) / MOVE_MS);
      show(blendMouths(from, goal, easeOut(progress)));
      if (progress === 1) {
        from = goal;
        step += 1;
        startedAt = now + HOLD_MS;
      }
      if (step < steps.length) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [symbol, prefersReducedMotion]);

  return mouth;
}

export function MouthView({ symbol }: { symbol: string }) {
  const shape = soundShape(symbol);
  const mouth = useMovingMouth(symbol);
  if (!shape || !mouth) return null;
  const drawing = drawMouth(mouth, shape.air);

  return (
    <svg
      className="mouth"
      viewBox="100 226 500 324"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Side view of the mouth. ${shape.how} The voice is ${shape.isVoiced ? "on" : "off"}.`}
    >
      <path className="mouth-skin" d={drawing.face} />
      <path className="mouth-neck" d="M4000 0H450Q540 180 530 380T560 700H4000Z" />
      <path
        className="mouth-nose"
        d="M152 272Q206 206 322 210Q424 212 462 262L448 296Q418 272 330 264Q246 266 204 284Q172 292 152 272Z"
      />
      <path
        className="mouth-folds"
        d="M196 262Q270 226 360 236Q410 242 432 262M230 270Q300 246 380 260"
      />
      <path className="mouth-inside" d={drawing.cavity} />
      <path className="mouth-gum" d="M204 326Q246 280 326 272.5V299.5Q258 302 214 340Z" />
      <path className="mouth-velum" d={drawing.velum} />
      <path className="mouth-tooth" d="M181 318L206 322Q206 336 197 351Q187 353 184 343Z" />
      <path className="mouth-tooth" d={drawing.lowerTeeth} />
      <path className="mouth-gum" d={drawing.lowerGum} />
      <path className="mouth-tongue" d={drawing.tongue} />
      {shape.start && <path className="mouth-start" d={tongueOutline(shape.start)} />}
      {drawing.air && <path className="mouth-air" d={drawing.air} strokeWidth={shape.airWidth} />}
      <g className="mouth-voice" data-voiced={shape.isVoiced || undefined}>
        <path d="M404 532h42M454 532h38" />
      </g>
      <text className="mouth-label" x="508" y="538">
        {shape.isVoiced ? "voice on" : "voice off"}
      </text>
    </svg>
  );
}
