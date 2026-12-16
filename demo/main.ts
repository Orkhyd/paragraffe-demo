import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { createDemoBackend, landingPath, prepareDemoDb } from "./backend";
import "./demo.css";
import { startDemo } from "./kit/start.ts";

const { db } = await startDemo({
  storageKey: "paragraffe-demo:db:v1",
  wasmUrl,
  dbOptions: { strict: true },
  prepare: (database) => prepareDemoDb(database),
  createHandler: (database) => createDemoBackend(database),
});

const { pathname } = window.location;
const target = landingPath(db, pathname, import.meta.env.BASE_URL);
if (target !== pathname) window.history.replaceState(null, "", target);

await import("../src/web/main.tsx");
