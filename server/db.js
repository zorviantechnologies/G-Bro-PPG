// G-Bro PPG Database Module
// Uses Node 24 native node:sqlite for zero-dependency persistent storage
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'gbro.db');
const db = new DatabaseSync(dbPath);

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS programs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    src TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS boards (
    id TEXT PRIMARY KEY,
    label TEXT,
    ip TEXT,
    fw TEXT,
    ap TEXT,
    last_seen INTEGER
  );

  CREATE TABLE IF NOT EXISTS quiz_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    opt_a TEXT NOT NULL,
    opt_b TEXT NOT NULL,
    opt_c TEXT NOT NULL,
    correct INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    student_name TEXT NOT NULL,
    board_id TEXT NOT NULL,
    status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS game_scores (
    game TEXT PRIMARY KEY,
    best_score INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

// Insert default settings if empty
const getSettingStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
const setSettingStmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
const getAllSettingsStmt = db.prepare('SELECT key, value FROM settings');

function getSetting(key, defaultValue = null) {
  const row = getSettingStmt.get(key);
  if (!row) return defaultValue;
  try {
    return JSON.parse(row.value);
  } catch {
    return row.value;
  }
}

function setSetting(key, value) {
  const strVal = typeof value === 'object' ? JSON.stringify(value) : String(value);
  setSettingStmt.run(key, strVal);
}

function getAllSettings() {
  const rows = getAllSettingsStmt.all();
  const res = {};
  for (const r of rows) {
    try {
      res[r.key] = JSON.parse(r.value);
    } catch {
      res[r.key] = r.value;
    }
  }
  return res;
}

// Default settings
if (!getSetting('provider')) setSetting('provider', 'gemini');
if (!getSetting('gemini_model')) setSetting('gemini_model', 'gemini-1.5-flash');
if (!getSetting('openai_model')) setSetting('openai_model', 'gpt-4o-mini');
if (!getSetting('language')) setSetting('language', 'en');
if (!getSetting('device_token')) setSetting('device_token', 'linkx-' + Math.random().toString(36).slice(2, 10));

// Programs queries
const listProgramsStmt = db.prepare('SELECT * FROM programs ORDER BY updated_at DESC');
const saveProgramStmt = db.prepare('INSERT OR REPLACE INTO programs (id, name, kind, src, updated_at) VALUES (?, ?, ?, ?, ?)');
const deleteProgramStmt = db.prepare('DELETE FROM programs WHERE id = ?');

function listPrograms() {
  return listProgramsStmt.all();
}

function saveProgram(p) {
  const id = p.id || (p.name + '_' + p.kind);
  const now = Date.now();
  saveProgramStmt.run(id, p.name, p.kind, p.src, now);
  return { id, name: p.name, kind: p.kind, src: p.src, updated_at: now };
}

function deleteProgram(id) {
  deleteProgramStmt.run(id);
}

// Game scores
const getScoreStmt = db.prepare('SELECT best_score FROM game_scores WHERE game = ?');
const saveScoreStmt = db.prepare('INSERT OR REPLACE INTO game_scores (game, best_score, updated_at) VALUES (?, ?, ?)');
const getAllScoresStmt = db.prepare('SELECT game, best_score FROM game_scores');

function getScores() {
  const rows = getAllScoresStmt.all();
  const res = {};
  for (const r of rows) res[r.game] = r.best_score;
  return res;
}

function saveScore(game, score) {
  const cur = getScoreStmt.get(game);
  if (!cur || score > cur.best_score) {
    saveScoreStmt.run(game, score, Date.now());
    return true;
  }
  return false;
}

module.exports = {
  db,
  getSetting,
  setSetting,
  getAllSettings,
  listPrograms,
  saveProgram,
  deleteProgram,
  getScores,
  saveScore
};
