import { Database } from "bun:sqlite";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type {
  Accent,
  EngineMode,
  ReadingMode,
  ReadingResult,
  ReadingSummary,
  WordAssessment,
} from "../../shared/types";
import type { PhonemeSample } from "../ledger/sounds";

const KEPT_RECORDINGS = 50;

const READINGS_COLUMNS = `
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'scripted',
    drill_id TEXT,
    title TEXT NOT NULL,
    paragraph TEXT NOT NULL,
    accent TEXT NOT NULL,
    engine TEXT NOT NULL,
    duration_ms INTEGER NOT NULL,
    accuracy REAL NOT NULL,
    fluency REAL NOT NULL,
    completeness REAL,
    prosody REAL,
    word_count INTEGER NOT NULL,
    missed_count INTEGER NOT NULL,
    work_count INTEGER NOT NULL,
    editor_note TEXT,
    words_json TEXT NOT NULL,
    has_audio INTEGER NOT NULL DEFAULT 0
`;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS readings (${READINGS_COLUMNS});
  CREATE INDEX IF NOT EXISTS readings_created_at ON readings (created_at);
  CREATE TABLE IF NOT EXISTS phoneme_samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reading_id TEXT NOT NULL REFERENCES readings (id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    symbol_key TEXT NOT NULL,
    symbol TEXT NOT NULL,
    trap_family TEXT NOT NULL,
    score REAL NOT NULL,
    accent TEXT NOT NULL,
    word TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS phoneme_samples_symbol ON phoneme_samples (symbol_key, created_at);
  CREATE INDEX IF NOT EXISTS phoneme_samples_reading ON phoneme_samples (reading_id);
`;

interface ReadingRow {
  id: string;
  created_at: string;
  mode: ReadingMode;
  drill_id: string | null;
  title: string;
  paragraph: string;
  accent: Accent;
  duration_ms: number;
  accuracy: number;
  fluency: number;
  completeness: number | null;
  prosody: number | null;
  word_count: number;
  missed_count: number;
  work_count: number;
  editor_note: string | null;
  words_json: string;
  has_audio: number;
  engine: EngineMode;
}

export interface SymbolTotals {
  sampleCount: number;
  averageScore: number;
}

export interface NewReading {
  result: ReadingResult;
  wordCount: number;
  samples: readonly PhonemeSample[];
}

export interface RecordedReading extends NewReading {
  audio: Uint8Array<ArrayBuffer>;
}

export type ReadingQueries = ReturnType<typeof createReadingQueries>;
export type ReadingStore = ReturnType<typeof openReadingStore>;

export function toAudioUrl(id: string): string {
  return `/api/readings/${id}/audio`;
}

function scoresOf({ accuracy, fluency, completeness, prosody }: ReadingRow) {
  return { accuracy, fluency, completeness, prosody };
}

function toSummary(row: ReadingRow): ReadingSummary {
  return {
    id: row.id,
    createdAt: row.created_at,
    title: row.title,
    accent: row.accent,
    scores: scoresOf(row),
    wordCount: row.word_count,
    missedCount: row.missed_count,
    workCount: row.work_count,
  };
}

function toResult(row: ReadingRow): ReadingResult {
  return {
    id: row.id,
    createdAt: row.created_at,
    mode: row.mode === "open" ? "open" : "scripted",
    drillId: row.drill_id,
    title: row.title,
    paragraph: row.paragraph,
    accent: row.accent,
    engine: row.engine,
    isDemo: row.engine === "demo",
    durationMs: row.duration_ms,
    scores: scoresOf(row),
    words: JSON.parse(row.words_json) as WordAssessment[],
    editorNote: row.editor_note,
    audioUrl: row.has_audio === 1 ? toAudioUrl(row.id) : null,
    tooLittleSpeech: null,
  };
}

function migrateReadingsTable(db: Database) {
  const columns = db
    .query<{ name: string; notnull: number }, []>("PRAGMA table_info(readings)")
    .all();
  const hasMode = columns.some(({ name }) => name === "mode");
  const requiresCompleteness = columns.some(
    ({ name, notnull }) => name === "completeness" && notnull === 1,
  );
  if (hasMode && !requiresCompleteness) return;
  db.run("PRAGMA foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.run(`CREATE TABLE readings_next (${READINGS_COLUMNS})`);
      db.run(
        `INSERT INTO readings_next (
          id, created_at, mode, drill_id, title, paragraph, accent, engine, duration_ms,
          accuracy, fluency, completeness, prosody, word_count, missed_count, work_count,
          editor_note, words_json, has_audio
        ) SELECT
          id, created_at, ${hasMode ? "mode" : "'scripted'"}, drill_id, title, paragraph, accent,
          engine, duration_ms, accuracy, fluency, completeness, prosody, word_count, missed_count,
          work_count, editor_note, words_json, has_audio
        FROM readings`,
      );
      db.run("DROP TABLE readings");
      db.run("ALTER TABLE readings_next RENAME TO readings");
      db.run("CREATE INDEX IF NOT EXISTS readings_created_at ON readings (created_at)");
    })();
  } finally {
    db.run("PRAGMA foreign_keys = ON");
  }
}

export function prepareSchema(db: Database) {
  db.run("PRAGMA foreign_keys = ON");
  db.run(SCHEMA);
  migrateReadingsTable(db);
}

export function createReadingQueries(db: Database) {
  const insert = db.transaction(({ result, wordCount, samples }: NewReading) => {
    const countMarks = (mark: string) => result.words.filter((word) => word.mark === mark).length;
    db.query(
      `INSERT INTO readings (
        id, created_at, mode, drill_id, title, paragraph, accent, engine, duration_ms, accuracy,
        fluency, completeness, prosody, word_count, missed_count, work_count, editor_note,
        words_json, has_audio
      ) VALUES (
        $id, $createdAt, $mode, $drillId, $title, $paragraph, $accent, $engine, $durationMs,
        $accuracy, $fluency, $completeness, $prosody, $wordCount, $missedCount, $workCount,
        $editorNote, $wordsJson, 1
      )`,
    ).run({
      id: result.id,
      createdAt: result.createdAt,
      mode: result.mode,
      drillId: result.drillId,
      title: result.title,
      paragraph: result.paragraph,
      accent: result.accent,
      engine: result.engine,
      durationMs: result.durationMs,
      accuracy: result.scores.accuracy,
      fluency: result.scores.fluency,
      completeness: result.scores.completeness,
      prosody: result.scores.prosody,
      wordCount,
      missedCount: countMarks("missed"),
      workCount: countMarks("work"),
      editorNote: result.editorNote,
      wordsJson: JSON.stringify(result.words),
    });
    const insertSample = db.query(
      `INSERT INTO phoneme_samples
        (reading_id, created_at, symbol_key, symbol, trap_family, score, accent, word)
      VALUES
        ($readingId, $createdAt, $symbolKey, $symbol, $trapFamily, $score, $accent, $word)`,
    );
    for (const { symbolKey, symbol, trapFamily, score, word } of samples) {
      insertSample.run({
        readingId: result.id,
        createdAt: result.createdAt,
        accent: result.accent,
        symbolKey,
        symbol,
        trapFamily,
        score,
        word,
      });
    }
  });

  return {
    insert,

    find(id: string): ReadingResult | null {
      const row = db.query<ReadingRow, [string]>("SELECT * FROM readings WHERE id = ?").get(id);
      return row ? toResult(row) : null;
    },

    recent(limit: number): ReadingSummary[] {
      return db
        .query<ReadingRow, [number]>(
          "SELECT * FROM readings ORDER BY created_at DESC, rowid DESC LIMIT ?",
        )
        .all(limit)
        .map(toSummary);
    },

    totals(): { readings: number; words: number } {
      const row = db
        .query<{ readings: number; words: number }, []>(
          "SELECT COUNT(*) AS readings, COALESCE(SUM(word_count), 0) AS words FROM readings",
        )
        .get();
      return row ?? { readings: 0, words: 0 };
    },

    readingDates(): string[] {
      return db
        .query<{ created_at: string }, []>("SELECT created_at FROM readings ORDER BY created_at")
        .all()
        .map((row) => row.created_at);
    },

    symbolTotals(): Map<string, SymbolTotals> {
      const rows = db
        .query<SymbolTotals & { symbolKey: string }, []>(
          `SELECT symbol_key AS symbolKey, COUNT(*) AS sampleCount, AVG(score) AS averageScore
          FROM phoneme_samples GROUP BY symbol_key`,
        )
        .all();
      return new Map(rows.map(({ symbolKey, ...totals }) => [symbolKey, totals]));
    },

    latestScores(symbolKey: string, limit: number): number[] {
      return db
        .query<{ score: number }, [string, number]>(
          `SELECT score FROM phoneme_samples WHERE symbol_key = ?
          ORDER BY created_at DESC, id DESC LIMIT ?`,
        )
        .all(symbolKey, limit)
        .map(({ score }) => score);
    },
  };
}

export function openReadingStore(dataDir: string) {
  const recordingsDir = join(dataDir, "recordings");
  mkdirSync(recordingsDir, { recursive: true });
  const db = new Database(join(dataDir, "paragraffe.sqlite"), { create: true, strict: true });
  db.run("PRAGMA busy_timeout = 5000");
  db.run("PRAGMA journal_mode = WAL");
  prepareSchema(db);

  const { insert, ...queries } = createReadingQueries(db);
  const recordingPath = (id: string) => join(recordingsDir, `${id}.wav`);

  function pruneRecordings() {
    const stale = db
      .query<{ id: string }, [number]>(
        `SELECT id FROM readings WHERE has_audio = 1 AND id NOT IN (
          SELECT id FROM readings ORDER BY created_at DESC, rowid DESC LIMIT ?
        )`,
      )
      .all(KEPT_RECORDINGS);
    for (const { id } of stale) {
      rmSync(recordingPath(id), { force: true });
      db.query("UPDATE readings SET has_audio = 0 WHERE id = ?").run(id);
    }
  }

  return {
    ...queries,

    async save({ audio, ...reading }: RecordedReading): Promise<ReadingResult> {
      const { result } = reading;
      if (result.isDemo || result.engine !== "azure") {
        throw new Error("Demo readings are never stored");
      }
      await Bun.write(recordingPath(result.id), audio);
      try {
        insert(reading);
      } catch (error) {
        rmSync(recordingPath(result.id), { force: true });
        throw error;
      }
      pruneRecordings();
      return { ...result, audioUrl: toAudioUrl(result.id) };
    },

    async findRecording(id: string): Promise<Bun.BunFile | null> {
      const row = db
        .query<{ id: string }, [string]>("SELECT id FROM readings WHERE id = ? AND has_audio = 1")
        .get(id);
      if (!row) return null;
      const file = Bun.file(recordingPath(row.id));
      return (await file.exists()) ? file : null;
    },

    close() {
      db.close();
    },
  };
}
