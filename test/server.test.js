import test from 'node:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scenario } from './scenario.js';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'nv-'));
process.env.PORT = '4979';
await import('../server/server.js');
await new Promise((r) => setTimeout(r, 150));
test('comptes, partage, accès et synchronisation', () => scenario('http://127.0.0.1:4979', { secret: async (_, pw) => pw }));
test.after(() => setTimeout(() => process.exit(), 50).unref());
