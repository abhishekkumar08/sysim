import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import os from 'os';

const DB_DIR = path.join(os.homedir(), '.sysim');
const DB_PATH = path.join(DB_DIR, 'data.db');

function ensureDir() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
}

export function createDatabase(dbPath?: string): Database.Database {
  ensureDir();
  const db = new Database(dbPath ?? DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scenario_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      completed_at INTEGER,
      score INTEGER NOT NULL DEFAULT 0,
      max_score INTEGER NOT NULL DEFAULT 0,
      choices TEXT NOT NULL DEFAULT '[]',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      twist_encountered INTEGER NOT NULL DEFAULT 0,
      dismissed_early INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_budget (
      date TEXT PRIMARY KEY,
      used_seconds INTEGER NOT NULL DEFAULT 0,
      scenarios_completed INTEGER NOT NULL DEFAULT 0,
      last_scenario_end_ts INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS concept_mastery (
      concept TEXT PRIMARY KEY,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval_days REAL NOT NULL DEFAULT 1.0,
      repetitions INTEGER NOT NULL DEFAULT 0,
      next_review_date TEXT,
      last_review_date TEXT,
      last_quality INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0
    );
  `);
}

export function closeDatabase(db: Database.Database) {
  db.close();
}
