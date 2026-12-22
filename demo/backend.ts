import type { Database as BunDatabase } from "bun:sqlite";
import {
  createReadingQueries,
  prepareSchema,
  type ReadingQueries,
  toAudioUrl,
} from "../src/server/db/database";
import { DRILLS } from "../src/server/drills/catalog";
import { errorResponse, serveAudio } from "../src/server/http";
import { buildLedger } from "../src/server/ledger/analytics";
import { extractSamples } from "../src/server/ledger/sounds";
import { createDemoReading, readForm } from "../src/server/readings/create";
import { decodeWav } from "../src/server/speech/wav";
import { countWords, MAX_PARAGRAPH_WORDS } from "../src/shared/scoring";
import type { ConfigResponse } from "../src/shared/types";
import type { DemoHandler } from "./kit/fetch-bridge.ts";
import type { Database } from "./kit/sqlite.ts";
import { LANDING_READING_ID, seedReadings } from "./seed";

const CONFIG: ConfigResponse = {
  engine: "demo",
  azureConfigured: false,
  llmConfigured: false,
  astraConfigured: false,
  maxWords: MAX_PARAGRAPH_WORDS,
  defaultAccent: "en-US",
};

type Recordings = Map<string, Blob>;

function asBunDatabase(db: Database): BunDatabase {
  return db as unknown as BunDatabase;
}

export function prepareDemoDb(db: Database, now = new Date()) {
  prepareSchema(asBunDatabase(db));
  const queries = createReadingQueries(asBunDatabase(db));
  if (queries.totals().readings === 0) seedReadings(queries, now);
}

export function landingPath(db: Database, pathname: string, base = "/"): string {
  const landing = `/reading/${LANDING_READING_ID}`;
  const readingId = pathname.match(/^\/reading\/([^/]+)\/?$/)?.[1];
  const queries = createReadingQueries(asBunDatabase(db));
  const isMissing = readingId !== undefined && queries.find(readingId) === null;
  const needsLanding = pathname === "/" || pathname === base || isMissing;
  return needsLanding && queries.find(LANDING_READING_ID) ? landing : pathname;
}

async function saveReading(
  request: Request,
  queries: ReadingQueries,
  recordings: Recordings,
  now: Date,
): Promise<Response> {
  const form = await readForm(request);
  if (form instanceof Response) return form;
  const samples = decodeWav(new Uint8Array(await form.audio.arrayBuffer()));
  const result = createDemoReading(form, samples, now);
  queries.insert({
    result,
    wordCount: countWords(result.paragraph),
    samples: extractSamples(result.words),
  });
  recordings.set(result.id, form.audio);
  return Response.json({ ...result, audioUrl: toAudioUrl(result.id) });
}

function loadReading(id: string, queries: ReadingQueries, recordings: Recordings): Response {
  const reading = queries.find(id);
  if (!reading) {
    return errorResponse(404, { error: "not_found", message: "This reading does not exist." });
  }
  return Response.json({ ...reading, audioUrl: recordings.has(id) ? toAudioUrl(id) : null });
}

async function loadRecording(
  id: string,
  request: Request,
  recordings: Recordings,
): Promise<Response> {
  const recording = recordings.get(id);
  return recording
    ? serveAudio(recording, request)
    : errorResponse(404, { error: "not_found", message: "This recording is not kept." });
}

export function createDemoBackend(db: Database, now = () => new Date()): DemoHandler {
  const queries = createReadingQueries(asBunDatabase(db));
  const recordings: Recordings = new Map();

  return async (request) => {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && pathname === "/api/readings") {
      return saveReading(request, queries, recordings, now());
    }
    if (request.method === "GET") {
      if (pathname === "/api/health") return Response.json({ ok: true, service: "paragraffe" });
      if (pathname === "/api/config") return Response.json(CONFIG);
      if (pathname === "/api/drills") return Response.json({ drills: DRILLS });
      if (pathname === "/api/ledger") return Response.json(buildLedger(queries, now()));
      const [, id, audio] = pathname.match(/^\/api\/readings\/([\w-]+)(\/audio)?$/) ?? [];
      if (id && audio) return loadRecording(id, request, recordings);
      if (id) return loadReading(id, queries, recordings);
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  };
}
