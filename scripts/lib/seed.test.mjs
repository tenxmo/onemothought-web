import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approved, parseSeed, partOfDay, toStreamFile } from './seed.mjs';

const fixture = new URL('../../tests/fixtures/seed/review.md', import.meta.url).pathname;
const script = new URL('../stream-import.mjs', import.meta.url).pathname;

test('parts of the day cover every hour once', () => {
  const parts = Array.from({ length: 24 }, (_, h) => partOfDay(h));
  assert.equal(parts[4], 'night'); assert.equal(parts[5], 'morning'); assert.equal(parts[11], 'morning');
  assert.equal(parts[12], 'afternoon'); assert.equal(parts[17], 'evening'); assert.equal(parts[21], 'night');
  assert.deepEqual([...new Set(parts)].sort(), ['afternoon', 'evening', 'morning', 'night']);
});

test('only ticked lines are approved; text, themes and part of day come through', () => {
  const items = approved(parseSeed(readFileSync(fixture, 'utf8')));
  assert.deepEqual(items.map((i) => [i.date, i.when, i.themes]), [
    ['2026-01-05', 'morning', ['alpha', 'beta']],
    ['2026-01-07', 'night', ['gamma']],
    ['2026-01-09', undefined, []],
  ]);
  assert.equal(items[1].text, 'A synthetic night statement with "inner quotes" kept.');
});

test('the clock time and the source never reach the stream file', () => {
  const [item] = approved(parseSeed(readFileSync(fixture, 'utf8')));
  const file = toStreamFile(item);
  assert.equal(file, '---\nthemes: [alpha, beta]\nwhen: morning\n---\n\nA synthetic morning statement.\n');
  assert.doesNotMatch(file, /08:15|source|nowhere/);
  assert.equal(toStreamFile({ text: 'Bare.', themes: [] }), 'Bare.\n');
});

test('two ticks on one day, or an unquoted statement, are refused', () => {
  assert.throws(() => approved(parseSeed('- [x] **2026-01-01** · "a"\n- [x] **2026-01-01** · "b"\n')), /two statements ticked/);
  assert.throws(() => parseSeed('- [x] **2026-01-01** · not quoted\n'), /must be in quotes/);
});

const run = (args, env = {}) => spawnSync('node', [script, ...args], { encoding: 'utf8', env: { ...process.env, PUBLIC_TERMS_FILE: '/nonexistent', ...env } });

test('import writes the ticked days, is idempotent, and refuses to overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'si-'));
  const first = run([fixture], { STREAM_DIR: dir });
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(readdirSync(dir).sort(), ['2026-01-05.md', '2026-01-07.md', '2026-01-09.md']);
  const again = run([fixture], { STREAM_DIR: dir });
  assert.match(again.stdout, /0 written/);
  writeFileSync(join(dir, '2026-01-09.md'), 'Something else.\n');
  const clash = run([fixture], { STREAM_DIR: dir });
  assert.equal(clash.status, 1);
  assert.match(clash.stderr, /already has a different statement/);
  assert.equal(readFileSync(join(dir, '2026-01-09.md'), 'utf8'), 'Something else.\n');
  assert.equal(run([fixture, '--replace'], { STREAM_DIR: dir }).status, 0);
  assert.equal(readFileSync(join(dir, '2026-01-09.md'), 'utf8'), 'A statement with no time and no themes.\n');
});

test('a leak anywhere stops the whole import, and a private term is not echoed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'si-'));
  const terms = join(dir, 'terms.txt');
  writeFileSync(terms, 'synthetic night\n');
  const res = run([fixture], { STREAM_DIR: dir, PUBLIC_TERMS_FILE: terms });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /line 11 \(2026-01-07\): private term/);
  assert.doesNotMatch(res.stderr, /synthetic night/i);
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.md')), []);
});

test('a private term inside a safe phrase does not stop the import; alone it does', () => {
  const dir = mkdtempSync(join(tmpdir(), 'si-'));
  const terms = join(dir, 'terms.txt');
  writeFileSync(terms, 'synthetic\nsafe: synthetic morning\nsafe: synthetic night\n');
  let res = run([fixture], { STREAM_DIR: dir, PUBLIC_TERMS_FILE: terms });
  assert.equal(res.status, 0, res.stderr);
  writeFileSync(terms, 'synthetic\nsafe: synthetic morning\n');
  rmSync(dir + '/2026-01-07.md');
  res = run([fixture], { STREAM_DIR: dir, PUBLIC_TERMS_FILE: terms });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /line 11 \(2026-01-07\): private term/);
});

test('dry run writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'si-'));
  const res = run([fixture, '--dry-run'], { STREAM_DIR: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /3 would change/);
  assert.deepEqual(readdirSync(dir), []);
});
