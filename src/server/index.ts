import { resolve, sep } from "node:path";
import { type Environment, readConfig } from "./config";
import { openReadingStore, type ReadingStore } from "./db/database";
import { DRILLS } from "./drills/catalog";
import { errorResponse, serveAudio } from "./http";
import { buildLedger } from "./ledger/analytics";
import { createReading, type ReadingContext } from "./readings/create";
import type { FetchLike } from "./speech/azure";

const DEFAULT_CLIENT_DIR = resolve(import.meta.dir, "../../dist/client");
const MAX_REQUEST_BYTES = 32 * 1024 * 1024;
const IDLE_TIMEOUT_SECONDS = 255;

interface AppOptions {
  clientDir?: string;
  dataDir?: string;
  env?: Environment;
  fetchImpl?: FetchLike;
  now?: () => Date;
}

interface ServerOptions extends AppOptions {
  port?: number;
}

function resolveClientPath(clientDir: string, pathname: string): string | null {
  try {
    const filePath = resolve(clientDir, `.${decodeURIComponent(pathname)}`);
    const isInside = filePath === clientDir || filePath.startsWith(clientDir + sep);
    return isInside && !filePath.includes("\0") ? filePath : null;
  } catch {
    return null;
  }
}

async function serveClient(clientDir: string, pathname: string): Promise<Response> {
  const filePath = resolveClientPath(clientDir, pathname);
  if (!filePath) return new Response("Not found", { status: 404 });

  const file = Bun.file(filePath);
  if (filePath !== clientDir && (await file.exists())) {
    const cacheControl = pathname.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "no-cache";
    return new Response(file, { headers: { "Cache-Control": cacheControl } });
  }

  const index = Bun.file(resolve(clientDir, "index.html"));
  const isPageRoute = !/\.[^/]+$/.test(pathname);
  if (isPageRoute && (await index.exists())) {
    return new Response(index, { headers: { "Cache-Control": "no-cache" } });
  }
  return new Response("Not found", { status: 404 });
}

function serveReading(store: ReadingStore, id: string): Response {
  const reading = store.find(id);
  return reading
    ? Response.json(reading)
    : errorResponse(404, { error: "not_found", message: "This reading does not exist." });
}

async function serveRecording(
  store: ReadingStore,
  id: string,
  request: Request,
): Promise<Response> {
  const recording = await store.findRecording(id);
  return recording
    ? serveAudio(recording, request)
    : errorResponse(404, { error: "not_found", message: "This recording is not kept." });
}

async function handleApi(
  request: Request,
  pathname: string,
  context: ReadingContext,
): Promise<Response> {
  if (pathname === "/api/readings" && request.method === "POST") {
    return createReading(request, context);
  }
  if (request.method === "GET" || request.method === "HEAD") {
    if (pathname === "/api/health") return Response.json({ ok: true, service: "paragraffe" });
    if (pathname === "/api/config") return Response.json(context.config.publicConfig);
    if (pathname === "/api/drills") return Response.json({ drills: DRILLS });
    if (pathname === "/api/ledger") {
      return Response.json(buildLedger(context.store(), context.now()));
    }
    const [, id, audio] = pathname.match(/^\/api\/readings\/([\w-]+)(\/audio)?$/) ?? [];
    if (id && audio) return serveRecording(context.store(), id, request);
    if (id) return serveReading(context.store(), id);
  }
  return Response.json({ error: "not_found" }, { status: 404 });
}

export function createApp(options: AppOptions = {}) {
  const clientDir = resolve(options.clientDir ?? DEFAULT_CLIENT_DIR);
  const config = readConfig(options.env ?? Bun.env, options.dataDir);
  let store: ReadingStore | null = null;
  const context: ReadingContext = {
    config,
    fetchImpl: options.fetchImpl ?? fetch,
    now: options.now ?? (() => new Date()),
    store: () => {
      store ??= openReadingStore(config.dataDir);
      return store;
    },
  };

  return {
    async fetch(request: Request): Promise<Response> {
      const { pathname } = new URL(request.url);
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        try {
          return await handleApi(request, pathname, context);
        } catch (error) {
          console.error(error);
          return errorResponse(500, {
            error: "internal_error",
            message: "Something went wrong on the server. Try again.",
            retryable: true,
          });
        }
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      return serveClient(clientDir, pathname);
    },
    close() {
      store?.close();
      store = null;
    },
  };
}

export function resolvePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT invalide : « ${value} »`);
  }
  return port;
}

export function startServer({ port = 3000, ...appOptions }: ServerOptions = {}) {
  return Bun.serve({
    port,
    maxRequestBodySize: MAX_REQUEST_BYTES,
    idleTimeout: IDLE_TIMEOUT_SECONDS,
    fetch: createApp(appOptions).fetch,
  });
}

if (import.meta.main) {
  const defaultPort = Bun.argv.includes("--dev") ? 3001 : 3000;
  const server = startServer({ port: resolvePort(Bun.env.PORT, defaultPort) });
  console.log(`Paragraffe écoute sur ${server.url}`);
}
