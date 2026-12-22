export interface NoteBoxes {
  heights: readonly number[];
  wanted: readonly number[];
  open: number | null;
  room: number;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function stack(heights: readonly number[]): number[] {
  return heights.map((_, index) => sum(heights.slice(0, index)));
}

export function placeNotes({ heights, wanted, open, room }: NoteBoxes): number[] {
  const total = sum(heights);
  if (total >= room) return stack(heights);
  const tops = wanted.map((want, index) => {
    const before = sum(heights.slice(0, index));
    const after = total - before;
    return Math.max(before, Math.min(want, room - after));
  });
  const first = open ?? 0;
  for (let index = first + 1; index < tops.length; index++) {
    const above = (tops[index - 1] ?? 0) + (heights[index - 1] ?? 0);
    tops[index] = Math.max(tops[index] ?? 0, above);
  }
  for (let index = first - 1; index >= 0; index--) {
    const below = (tops[index + 1] ?? 0) - (heights[index] ?? 0);
    tops[index] = Math.min(tops[index] ?? 0, below);
  }
  return tops;
}
