import pronunciations from "../../src/server/speech/data/cmudict-common.txt?raw";

export function readFileSync(path: string): string {
  if (path.endsWith("cmudict-common.txt")) return pronunciations;
  throw new Error(`File not bundled in the demo: ${path}`);
}

export function mkdirSync(): undefined {
  return undefined;
}

export function rmSync(): void {}
