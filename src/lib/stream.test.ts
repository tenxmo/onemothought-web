import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STREAM_THRESHOLD, groupBy, isLive, monthOf, neighbours, published, standing, themes, today, weekOf,
  type RawStatement,
} from './stream.ts';

const raw = (id: string, body = `statement ${id}`, data: RawStatement['data'] = {}): RawStatement => ({ id, body, data });

test('published orders by date and holds back future days', () => {
  const out = published([raw('2026-01-03'), raw('2026-01-01'), raw('2026-01-09')], '2026-01-05');
  assert.deepEqual(out.map((s) => s.date), ['2026-01-01', '2026-01-03']);
});

test('published includes the day itself', () => {
  assert.equal(published([raw('2026-01-05')], '2026-01-05').length, 1);
});

test('a malformed entry fails the build even when it is in the future', () => {
  assert.throws(() => published([raw('jan-5')], '2026-01-05'), /not a YYYY-MM-DD/);
  assert.throws(() => published([raw('2026-13-40')], '2026-01-05'), /not a YYYY-MM-DD/);
  assert.throws(() => published([raw('2027-01-01', '   ')], '2026-01-05'), /no statement/);
  assert.throws(() => published([raw('2026-01-01', 'x', { themes: ['Not A Slug'] })], '2026-01-05'), /slug/);
  assert.throws(() => published([raw('2026-01-01', 'x', { themes: ['a', 'b', 'c', 'd'] })], '2026-01-05'), /more than 3/);
});

test('today is the date in the home timezone, not UTC', () => {
  assert.equal(today(new Date('2026-12-08T04:30:00Z')), '2026-12-07');
  assert.equal(today(new Date('2026-12-08T05:30:00Z')), '2026-12-08');
});

test('the stream goes live at the threshold, not before', () => {
  const days = Array.from({ length: STREAM_THRESHOLD }, (_, i) => raw(`2026-01-${String(i + 1).padStart(2, '0')}`));
  assert.equal(isLive(published(days.slice(1), '2026-02-01')), false);
  assert.equal(isLive(published(days, '2026-02-01')), true);
});

test('ISO weeks cross the year boundary correctly', () => {
  assert.equal(weekOf('2026-12-07'), '2026-W50');
  assert.equal(weekOf('2026-12-31'), '2026-W53');
  assert.equal(weekOf('2027-01-03'), '2026-W53');
  assert.equal(weekOf('2027-01-04'), '2027-W01');
  assert.equal(weekOf('2025-12-29'), '2026-W01');
});

test('grouping partitions the stream and keeps date order', () => {
  const s = published([raw('2026-01-30'), raw('2026-02-01'), raw('2026-02-02'), raw('2026-03-15')], '2026-12-31');
  const months = groupBy(s, monthOf);
  assert.deepEqual(months.map((g) => g.key), ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(months.flatMap((g) => g.statements), s);
});

test('standing picks the marked statement, else the last of the stretch', () => {
  const s = published([
    raw('2026-12-07'), raw('2026-12-08', 'the marked one', { standsFor: ['week'] }), raw('2026-12-09'),
    raw('2026-12-14'), raw('2026-12-15'),
  ], '2026-12-31');
  const weeks = standing(s, 'week');
  assert.deepEqual(weeks.map((g) => [g.key, g.statements[0].date]), [['2026-W50', '2026-12-08'], ['2026-W51', '2026-12-15']]);
  const months = standing(s, 'month');
  assert.deepEqual(months.map((g) => [g.key, g.statements[0].date]), [['2026-12', '2026-12-15']]);
});

test('themes list every tagged statement once per theme, largest theme first', () => {
  const s = published([
    raw('2026-01-01', 'a', { themes: ['loop'] }),
    raw('2026-01-02', 'b', { themes: ['craft', 'loop'] }),
    raw('2026-01-03', 'c'),
  ], '2026-12-31');
  const t = themes(s);
  assert.deepEqual(t.map((g) => [g.key, g.statements.map((x) => x.date)]), [
    ['loop', ['2026-01-01', '2026-01-02']],
    ['craft', ['2026-01-02']],
  ]);
});

test('neighbours walk the journey and stop at its ends', () => {
  const s = published([raw('2026-01-01'), raw('2026-01-05'), raw('2026-01-09')], '2026-12-31');
  assert.equal(neighbours(s, '2026-01-01').prev, undefined);
  assert.equal(neighbours(s, '2026-01-05').prev?.date, '2026-01-01');
  assert.equal(neighbours(s, '2026-01-05').next?.date, '2026-01-09');
  assert.equal(neighbours(s, '2026-01-09').next, undefined);
  assert.deepEqual(neighbours(s, '2026-02-02'), {});
});

test('media is validated even on a held-back day, and carried on a published one', () => {
  const bad = raw('2027-01-01', 'x', { media: [{ kind: 'audio', src: 'room.m4a' }] });
  assert.throws(() => published([bad], '2026-01-05'), /needs a role/);
  const good = raw('2026-01-01', 'x', { when: 'night', media: [{ kind: 'audio', src: 'room.m4a', role: 'room' }] });
  const [s] = published([good], '2026-01-05');
  assert.equal(s.when, 'night');
  assert.equal(s.media[0].url, '/media/stream/2026-01-01/room.m4a');
});
