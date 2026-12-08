import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSE_THRESHOLD, parseVerse, publishedVerses, versesLive, type RawVerse } from './verse.ts';
import { byLabel } from './provenance.ts';

const body = 'me: first\nclaude: second\n\n\nme:   third  \nclaude: fourth: with a colon\n';

test('lines keep their voice and order; blank lines split stanzas', () => {
  assert.deepEqual(parseVerse('v', body), [
    [{ by: 'me', text: 'first' }, { by: 'claude', text: 'second' }],
    [{ by: 'me', text: 'third' }, { by: 'claude', text: 'fourth: with a colon' }],
  ]);
});

test('parsing loses no line and invents none', () => {
  const lines = parseVerse('v', body).flat();
  assert.equal(lines.length, body.split('\n').filter((l) => l.trim()).length);
});

test('a line without a voice fails', () => {
  assert.throws(() => parseVerse('v', 'me: a\nan orphan line\nclaude: b'), /every line starts with/);
  assert.throws(() => parseVerse('v', 'me: a\nClaude: b'), /every line starts with/);
  assert.throws(() => parseVerse('v', 'me:\nclaude: b'), /every line starts with/);
});

test('a verse needs both voices', () => {
  assert.throws(() => parseVerse('v', 'me: a\nme: b'), /both me and claude/);
  assert.throws(() => parseVerse('v', ''), /both me and claude/);
});

const raw = (id: string, date: string, b = body): RawVerse => ({ id, body: b, data: { date } });

test('future verses are held back but still validated; the rest are newest first', () => {
  const out = publishedVerses([raw('a', '2026-01-01'), raw('b', '2026-01-03'), raw('c', '2026-02-01')], '2026-01-05');
  assert.deepEqual(out.map((v) => v.id), ['b', 'a']);
  assert.throws(() => publishedVerses([raw('c', '2027-01-01', 'me: only')], '2026-01-05'), /both me and claude/);
});

test('verse is linked from the threshold', () => {
  const verses = publishedVerses(Array.from({ length: VERSE_THRESHOLD }, (_, i) => raw(`v${i}`, '2026-01-01')), '2026-01-05');
  assert.equal(versesLive(verses.slice(1)), false);
  assert.equal(versesLive(verses), true);
});

test('unclear authorship shows no label', () => {
  assert.equal(byLabel('me'), 'by: me');
  assert.equal(byLabel('claude'), 'by: claude');
  assert.equal(byLabel('unclear'), undefined);
});
