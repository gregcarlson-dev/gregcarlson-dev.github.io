import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as C from '../app/www/js/catalog.js';
test('library is complete and consistent', async () => {
  const first = C.CATALOG.length; await C.loadMore(); await C.loadMore(); assert.ok(C.CATALOG.length > first); assert.equal(C.CATALOG.length, C.TOTAL); assert.equal(new Set(C.CATALOG.map(w => w.id)).size, C.TOTAL);
  const cats = new Set(C.CATS.map(c => c[0])); for (const w of C.CATALOG) { assert.ok(cats.has(w.cat), w.id); assert.ok(w.name && w.src && w.blurb && typeof w.run === 'function', w.id); if (!w.builtin) assert.match(w.docs, /^https:/, w.id); }
  for (const c of cats) assert.ok(C.CATALOG.some(w => w.cat === c), c);
});
test('every address the widgets call is on the phone helper’s list', () => {
  const js = ['catalog', 'more'].map(f => readFileSync(new URL(`../app/www/js/${f}.js`, import.meta.url), 'utf8')).join('\n').split('\n').map(l => l.replace(/docs: '[^']*'|url: '[^']*'|url: [^,]*\+/g, '')).join('\n'), py = readFileSync(new URL('../app/helper.py', import.meta.url), 'utf8');
  for (const m of js.matchAll(/(?:c\.get\(|SDB = |const u = )[^;]*?https:\/\/([a-z0-9.\-]+)\//g)) assert.ok(py.includes(`'${m[1]}'`), m[1]);
});
