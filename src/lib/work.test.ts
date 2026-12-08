import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featured, hasMore, hasWriteUp, shown, type WorkLike } from './work.ts';

const w = (id: string, date: string, opts: Partial<WorkLike['data']> = {}, body = ''): WorkLike =>
  ({ id, body, data: { date, featured: false, draft: false, ...opts } });

test('drafts are never shown; the rest are newest first', () => {
  const out = shown([w('a', '2026-03'), w('b', '2026-08'), w('c', '2026-09', { draft: true })]);
  assert.deepEqual(out.map((e) => e.id), ['b', 'a']);
});

test('featured is a subset of shown', () => {
  const out = featured([w('a', '2026-03', { featured: true }), w('b', '2026-08'), w('c', '2026-09', { featured: true, draft: true })]);
  assert.deepEqual(out.map((e) => e.id), ['a']);
});

test('/work is linked only when it adds something to the homepage', () => {
  const home = [w('a', '2026-03', { featured: true }), w('b', '2026-08', { featured: true })];
  assert.equal(hasMore(home), false);
  assert.equal(hasMore([...home, w('c', '2026-09', { draft: true })]), false);
  assert.equal(hasMore([...home, w('c', '2026-09')]), true);
  assert.equal(hasMore([w('a', '2026-03', { featured: true }, 'A write-up.')]), true);
});

test('whitespace is not a write-up', () => {
  assert.equal(hasWriteUp(w('a', '2026-03', {}, '  \n')), false);
  assert.equal(hasWriteUp(w('a', '2026-03', {}, 'Text.')), true);
});
