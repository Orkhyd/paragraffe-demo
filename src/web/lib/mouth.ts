export type Point = readonly [x: number, y: number];

export interface MouthPosition {
  tongue: readonly Point[];
  jaw: number;
  round: number;
  seal: number;
  tuck: number;
  velum: number;
}

export type AirPath = "mouth" | "nose" | "held" | "none";

export interface SoundShape {
  end: MouthPosition;
  start: MouthPosition | null;
  isVoiced: boolean;
  air: AirPath;
  airWidth: number;
  how: string;
}

export interface MouthDrawing {
  face: string;
  cavity: string;
  velum: string;
  lowerTeeth: string;
  lowerGum: string;
  tongue: string;
  air: string | null;
}

const JAW_DROP = 34;
const PROTRUSION = 24;
const SURFACE_GAP = 13;
const THROAT_TOP: Point = [451, 505];

type Lips = Partial<Omit<MouthPosition, "tongue">>;

function position(tongue: readonly Point[], lips: Lips = {}): MouthPosition {
  return { tongue, jaw: 0, round: 0, seal: 0, tuck: 0, velum: 0, ...lips };
}

const BETWEEN_TEETH = position([
  [166, 366],
  [216, 364],
  [274, 358],
  [332, 364],
  [384, 400],
  [410, 480],
]);
const HISS = position([
  [203, 364],
  [226, 337],
  [280, 338],
  [334, 350],
  [386, 392],
  [410, 480],
]);
const HUSH = position(
  [
    [218, 384],
    [242, 350],
    [282, 319],
    [332, 330],
    [386, 390],
    [410, 480],
  ],
  { round: 0.6 },
);
const RIDGE_STOP: readonly Point[] = [
  [212, 345],
  [234, 325],
  [284, 342],
  [338, 352],
  [386, 392],
  [410, 480],
];
const TIP_STOP = position(RIDGE_STOP);
const ROUND_TIP_STOP = position(
  [
    [214, 346],
    [236, 323],
    [280, 312],
    [332, 330],
    [386, 390],
    [410, 480],
  ],
  { round: 0.6 },
);
const BACK_STOP: readonly Point[] = [
  [216, 404],
  [254, 390],
  [306, 353],
  [364, 310],
  [412, 326],
  [428, 470],
];
const RESTING: readonly Point[] = [
  [212, 400],
  [246, 384],
  [292, 378],
  [342, 386],
  [390, 418],
  [412, 486],
];
const LIPS_SHUT = position(RESTING, { seal: 1 });
const LIP_ON_TEETH = position(RESTING, { tuck: 1 });
const OPEN_BREATH = position(
  [
    [212, 408],
    [246, 394],
    [292, 390],
    [342, 394],
    [390, 422],
    [412, 486],
  ],
  { jaw: 0.35 },
);
const LIGHT_L = position([
  [208, 342],
  [240, 348],
  [288, 350],
  [338, 364],
  [386, 406],
  [410, 482],
]);
const DARK_L = position([
  [208, 342],
  [238, 362],
  [286, 388],
  [340, 356],
  [398, 346],
  [426, 470],
]);
const ENGLISH_R = position(
  [
    [240, 348],
    [262, 334],
    [302, 354],
    [350, 362],
    [400, 390],
    [424, 480],
  ],
  { round: 0.5 },
);
const FRENCH_R = position([
  [212, 404],
  [250, 394],
  [302, 376],
  [358, 344],
  [416, 338],
  [438, 466],
]);
const R_VOWEL = position(
  [
    [232, 374],
    [262, 350],
    [308, 338],
    [354, 350],
    [400, 392],
    [422, 482],
  ],
  { round: 0.25, jaw: 0.1 },
);
const TIGHT_ROUND = position(
  [
    [218, 402],
    [258, 384],
    [310, 352],
    [366, 326],
    [412, 342],
    [430, 470],
  ],
  { round: 1 },
);
const LONG_EE = position([
  [208, 380],
  [236, 347],
  [282, 321],
  [332, 328],
  [384, 384],
  [410, 480],
]);
const GLIDE_Y = position([
  [208, 378],
  [236, 342],
  [282, 316],
  [332, 322],
  [384, 380],
  [410, 480],
]);
const SHORT_I = position(
  [
    [211, 390],
    [242, 362],
    [290, 341],
    [340, 348],
    [388, 396],
    [411, 482],
  ],
  { jaw: 0.2 },
);
const SHORT_E = position(
  [
    [212, 402],
    [246, 376],
    [292, 358],
    [342, 366],
    [390, 406],
    [412, 484],
  ],
  { jaw: 0.45 },
);
const FLAT_A = position(
  [
    [210, 418],
    [244, 398],
    [290, 384],
    [340, 390],
    [390, 420],
    [412, 488],
  ],
  { jaw: 0.95 },
);
const OPEN_A = position(
  [
    [216, 418],
    [254, 404],
    [304, 392],
    [354, 392],
    [398, 416],
    [418, 488],
  ],
  { jaw: 0.95 },
);
const CENTRE_U = position(
  [
    [216, 406],
    [252, 390],
    [302, 374],
    [352, 374],
    [396, 408],
    [415, 486],
  ],
  { jaw: 0.5 },
);
const NEUTRAL = position(
  [
    [214, 396],
    [250, 378],
    [300, 364],
    [350, 366],
    [393, 402],
    [413, 484],
  ],
  { jaw: 0.2 },
);
const HELD_CENTRE = position(
  [
    [214, 394],
    [252, 372],
    [302, 356],
    [352, 360],
    [395, 400],
    [414, 484],
  ],
  { jaw: 0.25 },
);
const LOW_BACK: readonly Point[] = [
  [226, 420],
  [266, 412],
  [316, 402],
  [366, 386],
  [414, 396],
  [434, 486],
];
const OPEN_AH = position(LOW_BACK, { jaw: 1 });
const OPEN_O = position(LOW_BACK, { jaw: 0.8, round: 0.5 });
const LONG_AW = position(
  [
    [224, 412],
    [264, 398],
    [314, 374],
    [366, 354],
    [412, 370],
    [431, 480],
  ],
  { jaw: 0.5, round: 0.8 },
);
const CLOSE_O = position(
  [
    [222, 406],
    [260, 390],
    [312, 364],
    [364, 344],
    [410, 360],
    [430, 476],
  ],
  { jaw: 0.35, round: 0.75 },
);
const SHORT_OO = position(
  [
    [219, 404],
    [258, 388],
    [310, 358],
    [362, 338],
    [408, 354],
    [428, 474],
  ],
  { jaw: 0.15, round: 0.6 },
);
const LONG_OO = position(
  [
    [218, 402],
    [256, 382],
    [308, 346],
    [362, 324],
    [408, 342],
    [428, 470],
  ],
  { round: 1 },
);

type ShapeOptions = Partial<Pick<SoundShape, "start" | "air" | "airWidth" | "isVoiced">>;

function shape(end: MouthPosition, how: string, options: ShapeOptions = {}): SoundShape {
  return { end, start: null, isVoiced: true, air: "mouth", airWidth: 6, how, ...options };
}

const BREATHED = { isVoiced: false } as const;
const nasal = (mouth: MouthPosition): MouthPosition => ({ ...mouth, velum: 1 });

const SHAPES: Readonly<Record<string, SoundShape>> = {
  θ: shape(BETWEEN_TEETH, "The tongue tip rests between the teeth and the air is soft and wide.", {
    ...BREATHED,
    airWidth: 8,
  }),
  ð: shape(
    BETWEEN_TEETH,
    "The tongue tip rests between the teeth while the voice buzzes through the gap.",
    { airWidth: 8 },
  ),
  s: shape(HISS, "The tongue stays behind the teeth and the air comes out in a thin, sharp jet.", {
    ...BREATHED,
    airWidth: 3,
  }),
  z: shape(HISS, "The tongue stays behind the teeth and the voice buzzes in a thin jet of air.", {
    airWidth: 3,
  }),
  ʃ: shape(HUSH, "The tongue is drawn back, the lips push forward and the air rushes out.", {
    ...BREATHED,
    airWidth: 6,
  }),
  ʒ: shape(HUSH, "The tongue is drawn back, the lips push forward and the voice stays on."),
  tʃ: shape(HUSH, "The tongue tip closes behind the top teeth, then opens into a rush of air.", {
    ...BREATHED,
    start: ROUND_TIP_STOP,
  }),
  dʒ: shape(HUSH, "The tongue tip closes behind the top teeth, then opens with the voice on.", {
    start: ROUND_TIP_STOP,
  }),
  h: shape(OPEN_BREATH, "The mouth is open and breath comes out before the voice.", {
    ...BREATHED,
    airWidth: 11,
  }),
  f: shape(LIP_ON_TEETH, "The top teeth rest on the lower lip and the air slips between them.", {
    ...BREATHED,
    airWidth: 5,
  }),
  v: shape(LIP_ON_TEETH, "The top teeth rest on the lower lip while the voice buzzes.", {
    airWidth: 5,
  }),
  p: shape(LIPS_SHUT, "The lips close, hold the air, then let it go in a puff.", {
    ...BREATHED,
    air: "held",
  }),
  b: shape(LIPS_SHUT, "The lips close and the voice starts before they open.", { air: "held" }),
  t: shape(
    TIP_STOP,
    "The tongue tip closes behind the top teeth, then lets the air go in a puff.",
    {
      ...BREATHED,
      air: "held",
    },
  ),
  d: shape(TIP_STOP, "The tongue tip closes behind the top teeth with the voice on.", {
    air: "held",
  }),
  ɾ: shape(TIP_STOP, "The tongue tip taps once behind the top teeth and drops straight away.", {
    airWidth: 4,
    air: "held",
  }),
  k: shape(
    position(BACK_STOP),
    "The back of the tongue closes against the soft palate, then lets the air go in a puff.",
    { ...BREATHED, air: "held" },
  ),
  ɡ: shape(
    position(BACK_STOP),
    "The back of the tongue closes against the soft palate with the voice on.",
    { air: "held" },
  ),
  m: shape(nasal(LIPS_SHUT), "The lips stay closed and the sound comes out through the nose.", {
    air: "nose",
  }),
  n: shape(
    nasal(TIP_STOP),
    "The tongue tip closes behind the top teeth and the sound goes through the nose.",
    { air: "nose" },
  ),
  ŋ: shape(
    nasal(position(BACK_STOP)),
    "The back of the tongue closes the mouth and the sound goes through the nose.",
    { air: "nose" },
  ),
  l: shape(LIGHT_L, "The tongue tip touches behind the top teeth and the back stays low.", {
    airWidth: 5,
  }),
  ɫ: shape(DARK_L, "The tongue tip touches behind the top teeth and the back rises.", {
    airWidth: 5,
  }),
  ɹ: shape(ENGLISH_R, "The tongue tip is drawn up and back and touches nothing."),
  ʁ: shape(FRENCH_R, "The back of the tongue rubs against the throat.", { airWidth: 4 }),
  w: shape(TIGHT_ROUND, "The lips make a tight circle, then open quickly into the vowel."),
  j: shape(GLIDE_Y, "The front of the tongue rises close to the palate and slides into the vowel."),
  iː: shape(LONG_EE, "The front of the tongue is high, the lips are spread and the vowel is long."),
  ɪ: shape(SHORT_I, "The tongue sits a little lower and further back, and the lips are relaxed."),
  ɛ: shape(SHORT_E, "The mouth is half open and the vowel is short."),
  æ: shape(FLAT_A, "The jaw drops and the tongue lies low and forward."),
  a: shape(OPEN_A, "The mouth is open and the tongue lies low."),
  ʌ: shape(CENTRE_U, "The mouth is half open, with the tongue and lips relaxed in the centre."),
  ə: shape(NEUTRAL, "Everything is relaxed, the jaw is almost closed and the vowel is very short."),
  ɜː: shape(HELD_CENTRE, "The tongue lies flat in the middle and the lips are relaxed."),
  ɝ: shape(R_VOWEL, "The tongue is bunched in the middle and the tip touches nothing."),
  ɚ: shape(R_VOWEL, "The tongue is bunched in the middle and the ending stays short and weak."),
  ɑː: shape(OPEN_AH, "The jaw drops, the tongue lies low and back, and the lips are not rounded."),
  ɒ: shape(OPEN_O, "The jaw drops, the tongue lies low and back, and the lips round slightly."),
  ɔː: shape(LONG_AW, "The lips round, the back of the tongue is low and the vowel is long."),
  ʊ: shape(SHORT_OO, "The lips round only a little and the vowel is short."),
  uː: shape(LONG_OO, "The lips make a small circle, the back of the tongue is high."),
  eɪ: shape(SHORT_I, "The mouth starts half open and closes towards a short i.", {
    start: SHORT_E,
  }),
  aɪ: shape(SHORT_I, "The mouth starts wide open and closes towards a short i.", { start: OPEN_A }),
  ɔɪ: shape(SHORT_I, "The lips start round, then the tongue slides forward.", { start: LONG_AW }),
  aʊ: shape(SHORT_OO, "The mouth starts wide open, then the lips close into a circle.", {
    start: OPEN_A,
  }),
  oʊ: shape(SHORT_OO, "The lips start round and close a little more during the vowel.", {
    start: CLOSE_O,
  }),
  əʊ: shape(SHORT_OO, "The mouth starts relaxed, then the lips close into a circle.", {
    start: NEUTRAL,
  }),
  ɪə: shape(NEUTRAL, "The tongue starts high and forward, then relaxes to the middle.", {
    start: SHORT_I,
  }),
  eə: shape(NEUTRAL, "The mouth starts half open, then the tongue relaxes to the middle.", {
    start: SHORT_E,
  }),
  ʊə: shape(NEUTRAL, "The lips start round, then everything relaxes to the middle.", {
    start: SHORT_OO,
  }),
  aɪə: shape(NEUTRAL, "The mouth starts wide open, closes a little, then relaxes.", {
    start: OPEN_A,
  }),
  aʊə: shape(NEUTRAL, "The mouth starts wide open, the lips round, then everything relaxes.", {
    start: OPEN_A,
  }),
  "": shape(OPEN_BREATH, "The voice starts straight away, with no breath before the vowel.", {
    air: "none",
  }),
};

const ALIASES: Readonly<Record<string, string>> = {
  i: "iː",
  u: "uː",
  ɑ: "ɑː",
  ɔ: "ɔː",
  ɜ: "ɜː",
  e: "ɛ",
  r: "ɹ",
  g: "ɡ",
};

export function soundShape(symbol: string): SoundShape | null {
  return SHAPES[symbol] ?? SHAPES[ALIASES[symbol] ?? symbol] ?? null;
}

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function blendMouths(from: MouthPosition, to: MouthPosition, amount: number): MouthPosition {
  return {
    tongue: to.tongue.map(([x, y], index) => {
      const [startX, startY] = from.tongue[index] ?? [x, y];
      return [mix(startX, x, amount), mix(startY, y, amount)] as const;
    }),
    jaw: mix(from.jaw, to.jaw, amount),
    round: mix(from.round, to.round, amount),
    seal: mix(from.seal, to.seal, amount),
    tuck: mix(from.tuck, to.tuck, amount),
    velum: mix(from.velum, to.velum, amount),
  };
}

function at(x: number, y: number): string {
  return `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
}

function closedCurve(points: readonly Point[]): string {
  const count = points.length;
  const point = (index: number): Point => points[(index + count) % count] ?? [0, 0];
  const segments = points.map((_, index) => {
    const [beforeX, beforeY] = point(index - 1);
    const [startX, startY] = point(index);
    const [endX, endY] = point(index + 1);
    const [afterX, afterY] = point(index + 2);
    return `C${at(startX + (endX - beforeX) / 6, startY + (endY - beforeY) / 6)} ${at(
      endX - (afterX - startX) / 6,
      endY - (afterY - startY) / 6,
    )} ${at(endX, endY)}`;
  });
  return `M${at(...point(0))}${segments.join("")}Z`;
}

export function tongueOutline({ tongue, jaw }: MouthPosition): string {
  const drop = jaw * JAW_DROP;
  const [tipX, tipY] = tongue[0] ?? [212, 400];
  return closedCurve([
    ...tongue,
    [402, 590],
    [340, 520 + drop * 0.4],
    [262, 470 + drop * 0.8],
    [224, 438 + drop],
    [tipX + 18, Math.min(424 + drop, tipY + 24)],
  ]);
}

function faceOutline({ jaw, round, seal, tuck }: MouthPosition): string {
  const drop = jaw * JAW_DROP;
  const upperX = -round * PROTRUSION;
  const upperY = 358 + seal * 11 + round * 3;
  const lowerX = -round * PROTRUSION + tuck * 24;
  const lowerY = mix(mix(381 + drop - round * 4, 369, seal), 353, tuck);
  const lipDepth = 34 - seal * 4 + tuck * 26;
  return [
    "M4000 0H250C206 60 196 130 190 176Q184 200 160 226L116 268Q106 286 134 292L164 296",
    `Q${at(172 + upperX * 0.4, 308)} ${at(158 + upperX, 322)}`,
    `Q${at(130 + upperX, 332)} ${at(136 + upperX, upperY - 10)}`,
    `Q${at(144 + upperX, upperY + 1)} ${at(178, upperY)}`,
    `L${at(178 + tuck * 12, lowerY)}`,
    `Q${at(142 + lowerX, lowerY - 2)} ${at(140 + lowerX, lowerY + 16)}`,
    `Q${at(144 + lowerX, lowerY + lipDepth)} ${at(170, 416 + drop)}`,
    `Q${at(176, 432 + drop)} ${at(158, 456 + drop)}`,
    `Q${at(152, 506 + drop)} ${at(214, 528 + drop * 0.7)}`,
    `Q${at(290, 548 + drop * 0.3)} 330 566Q346 590 340 700H4000Z`,
  ].join("");
}

function cavityOutline({ jaw }: MouthPosition): string {
  const drop = jaw * JAW_DROP;
  return [
    "M176 359L198 350L212 330Q250 290 330 284Q396 284 430 296",
    "Q452 288 458 262Q478 258 488 280L496 700H402L396 584",
    `Q376 520 330 ${at(508 + drop * 0.5, 0).split(" ")[0]}`,
    `L${at(214, 446 + drop)}Q${at(198, 428 + drop)} ${at(198, 410 + drop)}L${at(176, 380 + drop)}Z`,
  ].join("");
}

function velumOutline({ velum }: MouthPosition): string {
  const bend = at(mix(436, 440, velum), mix(284, 296, velum));
  return `M326 286C${at(mix(382, 398, velum), 286)} ${bend} ${at(mix(476, 438, velum), mix(322, 380, velum))}`;
}

function teethOutline({ jaw }: MouthPosition): string {
  const drop = jaw * JAW_DROP;
  return `M${at(183, 420 + drop)}L${at(206, 420 + drop)}Q${at(206, 396 + drop)} ${at(198, 380 + drop)}Q${at(189, 376 + drop)} ${at(187, 388 + drop)}Z`;
}

function gumOutline({ jaw }: MouthPosition): string {
  const drop = jaw * JAW_DROP;
  return `M${at(180, 418 + drop)}Q${at(196, 412 + drop)} ${at(214, 422 + drop)}L${at(236, 452 + drop)} ${at(214, 470 + drop)}Q${at(186, 462 + drop)} ${at(180, 440 + drop)}Z`;
}

function curveThrough(points: readonly Point[]): string {
  const point = (index: number): Point =>
    points[Math.max(0, Math.min(points.length - 1, index))] ?? THROAT_TOP;
  return points
    .slice(1)
    .map((_, index) => {
      const [beforeX, beforeY] = index === 0 ? [THROAT_TOP[0] + 1, 640] : point(index - 1);
      const [startX, startY] = point(index);
      const [endX, endY] = point(index + 1);
      const [afterX, afterY] = point(index + 2);
      return `C${at(startX + (endX - beforeX) / 6, startY + (endY - beforeY) / 6)} ${at(
        endX - (afterX - startX) / 6,
        endY - (afterY - startY) / 6,
      )} ${at(endX, endY)}`;
    })
    .join("");
}

function closureIndex(tongue: readonly Point[]): number {
  let closest = 0;
  let smallest = Number.POSITIVE_INFINITY;
  for (const [index, [x, y]] of tongue.entries()) {
    const palate = x < 258 ? 340 - (x - 214) * 0.85 : x < 372 ? 302 : 306;
    if (y - palate >= smallest) continue;
    closest = index;
    smallest = y - palate;
  }
  return closest;
}

function exitPoints({ tongue, jaw, tuck }: MouthPosition): Point[] {
  const [tipX, tipY] = tongue[0] ?? [212, 400];
  if (tuck > 0.5)
    return [
      [204, 358],
      [184, 354],
      [150, 364],
      [20, 368],
    ];
  if (tipX < 190)
    return [
      [tipX, tipY - SURFACE_GAP],
      [20, 352],
    ];
  const middle = 368 + jaw * JAW_DROP * 0.5;
  const overTip: Point[] = tipY < middle - 8 ? [[tipX, tipY - SURFACE_GAP * 0.7]] : [];
  return [...overTip, [186, middle], [20, middle]];
}

function airOutline(mouth: MouthPosition, air: AirPath): string | null {
  if (air === "none") return null;
  if (air === "nose") {
    return "M446 640C452 560 470 470 470 380S478 282 440 250S250 208 184 258L146 296L96 334";
  }
  const above = mouth.tongue.map(
    ([x, y], index): Point => (index === 4 ? [x + 18, y - 4] : [x, y - SURFACE_GAP]),
  );
  const start = `M452 640L${at(...THROAT_TOP)}`;
  if (air === "held") {
    const last = mouth.seal > 0.5 ? 0 : closureIndex(mouth.tongue) + 1;
    return start + curveThrough([THROAT_TOP, ...above.slice(last, 5).reverse()]);
  }
  return start + curveThrough([THROAT_TOP, ...above.slice(1, 5).reverse(), ...exitPoints(mouth)]);
}

export function drawMouth(mouth: MouthPosition, air: AirPath): MouthDrawing {
  return {
    face: faceOutline(mouth),
    cavity: cavityOutline(mouth),
    velum: velumOutline(mouth),
    lowerTeeth: teethOutline(mouth),
    lowerGum: gumOutline(mouth),
    tongue: tongueOutline(mouth),
    air: airOutline(mouth, air),
  };
}
