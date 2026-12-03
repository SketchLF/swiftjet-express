import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_FILE = join(here, '..', '..', 'data', 'swiftjet.db');

/** Open (or create) the database and make sure every table exists. */
export function openDatabase(file = DEFAULT_DB_FILE) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'));
  return db;
}

const depth = new WeakMap();

/**
 * Run fn inside a transaction. Nested calls join the outer transaction,
 * so a service can call another service without breaking atomicity.
 */
export function tx(db, fn) {
  const d = depth.get(db) || 0;
  if (d > 0) {
    depth.set(db, d + 1);
    try {
      return fn();
    } finally {
      depth.set(db, depth.get(db) - 1);
    }
  }
  db.exec('BEGIN IMMEDIATE');
  depth.set(db, 1);
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    depth.set(db, 0);
  }
}
