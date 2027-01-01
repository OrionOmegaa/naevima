import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCHEMA } from './schema.js';

export const DATA_DIR = resolve(process.env.DATA_DIR || join(import.meta.dirname, '..', 'data'));
export const UPLOADS = join(DATA_DIR, 'uploads');
mkdirSync(UPLOADS, { recursive: true });

export const db = new DatabaseSync(join(DATA_DIR, 'naevima.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 4000;
${SCHEMA}`);

const cache = new Map();
const prep = (sql) => {
  let s = cache.get(sql);
  if (!s) cache.set(sql, (s = db.prepare(sql)));
  return s;
};
export const get = (sql, ...a) => prep(sql).get(...a);
export const all = (sql, ...a) => prep(sql).all(...a);
export const run = (sql, ...a) => prep(sql).run(...a);
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
