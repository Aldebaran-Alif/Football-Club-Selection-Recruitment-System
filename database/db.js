const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { seed } = require('./seed');

const DB_PATH = path.join(__dirname, '..', 'database.sqlite');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schema);
    migrate(db);
    seed(db);
  }
  return db;
}

function migrate(db) {
  const cols = db.prepare('PRAGMA table_info(system_config)').all();
  if (!cols.find((c) => c.name === 'roster_published')) {
    db.exec('ALTER TABLE system_config ADD COLUMN roster_published INTEGER NOT NULL DEFAULT 0');
  }
  const rosterCols = db.prepare('PRAGMA table_info(roster_assignments)').all();
  if (!rosterCols.find((c) => c.name === 'jersey_number')) {
    db.exec('ALTER TABLE roster_assignments ADD COLUMN jersey_number INTEGER');
  }
}

function generateRegistrationNumber() {
  const database = getDb();
  const year = new Date().getFullYear();
  const row = database.prepare('SELECT reg_counter FROM system_config WHERE id = 1').get();
  const next = (row?.reg_counter || 0) + 1;
  database.prepare('UPDATE system_config SET reg_counter = ? WHERE id = 1').run(next);
  return `FC-${year}-${String(next).padStart(4, '0')}`;
}

module.exports = { getDb, generateRegistrationNumber };
