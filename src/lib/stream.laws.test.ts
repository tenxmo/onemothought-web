// Laws of the stream's views, checked over random streams (seeded, so a failure reproduces).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBy, monthOf, published, standing, themes, weekOf, type RawStatement, type Statement } from './stream.ts';

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const THEMES = ['a', 'b', 'c', 'd'];
function day(r: () => number, from = Date.UTC(2025, 11, 1), span = 120) {
  return new Date(from + Math.floor(r() * span) * 86_400_000).toISOString().slice(0, 10);
}
function stream(r: () => number, n: number): RawStatement[] {
  const days = new Set<string>();
  while (days.size < n) days.add(day(r));
  return [...days].map((d) => ({
    id: d,
    body: `s ${d}`,
    data: {
      themes: THEMES.filter(() => r() < 0.3).slice(0, 3),
      standsFor: r() < 0.15 ? ['week'] : r() < 0.05 ? ['month'] : [],
    },
  }));
}
function shuffle<T>(r: () => number, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const TRIALS = 400;
const END = '2099-12-31';

test('order of the files does not matter (published is a function of the set)', () => {
  const r = rng(1);
  for (let t = 0; t < TRIALS; t += 1) {
    const s = stream(r, 1 + Math.floor(r() * 30));
    assert.deepEqual(published(shuffle(r, s), END), published(s, END));
  }
});

test('the views partition the stream and add nothing', () => {
  const r = rng(2);
  for (let t = 0; t < TRIALS; t += 1) {
    const all = published(stream(r, 1 + Math.floor(r() * 30)), END);
    for (const keyOf of [weekOf, monthOf]) assert.deepEqual(groupBy(all, keyOf).flatMap((g) => g.statements), all);
    for (const level of ['week', 'month'] as const) {
      for (const g of standing(all, level)) {
        assert.equal(g.statements.length, 1);
        assert.ok(all.includes(g.statements[0]), 'a standing statement is one of the stream');
      }
    }
    for (const g of themes(all)) {
      const dates = g.statements.map((s: Statement) => s.date);
      assert.deepEqual(dates, [...dates].sort(), 'each theme is in date order');
      assert.ok(g.statements.every((s) => s.themes.includes(g.key) && all.includes(s)));
    }
  }
});

test('appending a later day changes no earlier day, and no closed week or month', () => {
  const r = rng(3);
  for (let t = 0; t < TRIALS; t += 1) {
    const before = stream(r, 1 + Math.floor(r() * 25));
    const last = before.map((s) => s.id).sort().at(-1)!;
    const next = new Date(Date.parse(`${last}T00:00:00Z`) + (1 + Math.floor(r() * 20)) * 86_400_000).toISOString().slice(0, 10);
    const added: RawStatement = { id: next, body: `s ${next}`, data: { themes: ['a'], standsFor: r() < 0.5 ? ['week'] : [] } };
    const a = published(before, END);
    const b = published([...before, added], END);
    assert.deepEqual(b.slice(0, -1), a, 'every earlier day is unchanged and still in place');
    for (const [level, keyOf] of [['week', weekOf], ['month', monthOf]] as const) {
      const was = new Map(standing(a, level).map((g) => [g.key, g.statements[0].date]));
      for (const g of standing(b, level)) {
        if (g.key !== keyOf(next)) assert.equal(g.statements[0].date, was.get(g.key), `${level} ${g.key} changed`);
      }
    }
  }
});

test('the open week can change when a day is added (this is why "closed" matters)', () => {
  const s = (id: string, standsFor: ('week' | 'month')[] = []): RawStatement => ({ id, body: id, data: { standsFor } });
  const a = standing(published([s('2026-12-07')], END), 'week');
  const b = standing(published([s('2026-12-07'), s('2026-12-09')], END), 'week');
  assert.notEqual(a[0].statements[0].date, b[0].statements[0].date);
});
