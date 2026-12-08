import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseJsonl, proseLines, sentences, turns } from './transcript.mjs';
import { parseVerse } from '../../src/lib/verse.ts';

const fixture = new URL('../../tests/fixtures/transcript/session.jsonl', import.meta.url).pathname;
const script = new URL('../verse-candidates.mjs', import.meta.url).pathname;
const records = parseJsonl(readFileSync(fixture, 'utf8'));

test('only his typed words and Claude\'s prose come through, in order', () => {
  assert.deepEqual(turns(records), [
    { by: 'me', lines: ['A synthetic opening line.', 'And a second sentence!'] },
    { by: 'claude', lines: ['A synthetic reply.', 'It has two sentences.', 'A bullet with a link.', 'A follow-up from the same voice, merged into one stanza.'] },
    { by: 'me', lines: ['Look at this:', 'That is what I mean.'] },
    { by: 'claude', lines: ['Write to someone@example.com about it.', 'A clean closing line.'] },
  ]);
});

test('nothing he did not type is labelled his', () => {
  const mine = turns(records).filter((t) => t.by === 'me').flatMap((t) => t.lines).join(' ');
  for (const absent of ['Hook context', 'tool output', 'Meta text', 'background task', 'Set model', 'Pasted words', 'subagent']) {
    assert.ok(!mine.includes(absent), absent);
  }
});

test('code, tables, footers and thinking never become lines', () => {
  const all = turns(records).flatMap((t) => t.lines).join(' ');
  for (const absent of ['code block', 'table', '— cc', 'private reasoning', 'https://example.com']) assert.ok(!all.includes(absent), absent);
});

test('sentences keep their own words exactly', () => {
  assert.deepEqual(sentences('One. Two? Three! v2.0 stays whole'), ['One.', 'Two?', 'Three!', 'v2.0 stays whole']);
  assert.equal(sentences('How do we improve by >= 1%?').join(' '), 'How do we improve by >= 1%?');
  assert.deepEqual(proseLines('## Head\n- [x] **done** item\n> quoted\n---'), ['Head', 'done item']);
});

const run = (args, env = {}) => spawnSync('node', [script, ...args], { encoding: 'utf8', env: { ...process.env, PUBLIC_TERMS_FILE: '/nonexistent', ...env } });

test('the candidates file is a valid verse, with leaking lines left out', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'vc-')), 'candidates.md');
  const res = run([fixture, '--out', out]);
  assert.equal(res.status, 0, res.stderr);
  const text = readFileSync(out, 'utf8');
  assert.match(text, /^---\ndate: 2026-02-01\n/);
  assert.match(text, /4 lines by me, 4 by claude, 1 left out/);
  assert.doesNotMatch(text, /someone@example\.com/);
  const body = text.split('---\n').slice(2).join('---\n');
  assert.equal(parseVerse('candidates', body).flat().length, 8);
  assert.doesNotMatch(text, /Write to/); // the whole line goes, not just the sentence holding the match
});

test('under an agent it refuses a real transcript', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vc-'));
  const res = run([join(dir, 'real.jsonl'), '--out', join(dir, 'x.md')], { CLAUDECODE: '1' });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /refusing under an agent/);
});

test('a check on whole lines catches what a sentence split would hide', () => {
  const line = 'Mail someone@example. com today. Then rest.';
  const seen = [];
  turns([{ type: 'assistant', message: { content: [{ type: 'text', text: line }] } }], (l) => { seen.push(l); return true; });
  assert.deepEqual(seen, [line]);
});
