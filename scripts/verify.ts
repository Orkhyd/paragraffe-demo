import { resolve } from "node:path";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dir, "..");
const MAX_LINES = 40;
const HEAD_LINES = 28;

interface Step {
  name: string;
  args: string[];
}

interface StepResult extends Step {
  ok: boolean;
  output: string;
  durationMs: number;
}

const { values: flags } = parseArgs({
  options: {
    fast: { type: "boolean", default: false },
    full: { type: "boolean", default: false },
    quiet: { type: "boolean", default: false },
  },
});

const steps: Step[] = [
  { name: "biome", args: ["x", "--bun", "biome", "check", "."] },
  { name: "tests", args: ["test", "--only-failures"] },
];
if (!flags.fast) steps.push({ name: "tsc", args: ["x", "--bun", "tsc", "--noEmit"] });
if (flags.full) steps.push({ name: "build", args: ["x", "--bun", "vite", "build"] });

async function runStep(step: Step): Promise<StepResult> {
  const startedAt = performance.now();
  const child = Bun.spawn([process.execPath, ...step.args], {
    cwd: ROOT,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: undefined },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return {
    ...step,
    ok: exitCode === 0,
    output: `${stdout}\n${stderr}`,
    durationMs: performance.now() - startedAt,
  };
}

function summarize(output: string): string {
  const lines = output.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length <= MAX_LINES) return lines.join("\n");
  const tailLines = MAX_LINES - HEAD_LINES - 1;
  return [
    ...lines.slice(0, HEAD_LINES),
    `… ${lines.length - HEAD_LINES - tailLines} lignes masquées …`,
    ...lines.slice(-tailLines),
  ].join("\n");
}

const results = await Promise.all(steps.map(runStep));
const failures = results.filter((result) => !result.ok);

if (!flags.quiet) {
  for (const { name, ok, durationMs } of results) {
    console.log(`${ok ? "✓" : "✗"} ${name} (${(durationMs / 1000).toFixed(1)} s)`);
  }
}
for (const { name, output } of failures) {
  console.error(`\n✗ ${name}\n${summarize(output)}`);
}
process.exitCode = failures.length > 0 ? 1 : 0;
