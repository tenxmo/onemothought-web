// The stream: one statement a day, in the order they were made.
// Pure functions only (no Astro imports) so `node --test` can run them.

import { mediaFor, type Media, type RawMedia, type When } from './media.ts';

export const STREAM_THRESHOLD = 7;
export const MAX_THEMES = 3;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const THEME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export type Standing = 'week' | 'month';

export interface RawStatement {
  id: string;
  body?: string;
  data: { themes?: string[]; standsFor?: Standing[]; when?: When; media?: RawMedia[] };
}

export interface Statement {
  date: string; // YYYY-MM-DD, also the permalink
  text: string;
  themes: string[];
  standsFor: Standing[];
  when?: When; // part of the day it was said; never a clock time
  media: Media[];
}

/** Today's date in the site's home timezone, as YYYY-MM-DD. */
export function today(now: Date = new Date(), timeZone = 'America/New_York'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Validate and order the statements that may be shown on `day`.
 * A file dated after `day` is held back; a malformed one fails the build,
 * so a bad entry can never go out half-rendered.
 */
export function published(raw: RawStatement[], day: string = today()): Statement[] {
  const out: Statement[] = [];
  for (const entry of raw) {
    const date = entry.id;
    if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
      throw new Error(`stream: "${entry.id}" is not a YYYY-MM-DD date`);
    }
    const text = (entry.body ?? '').trim();
    if (!text) throw new Error(`stream: ${date} has no statement`);
    const themes = entry.data.themes ?? [];
    if (themes.length > MAX_THEMES) throw new Error(`stream: ${date} has more than ${MAX_THEMES} themes`);
    for (const theme of themes) {
      if (!THEME.test(theme)) throw new Error(`stream: ${date} theme "${theme}" is not a lowercase slug`);
    }
    const media = mediaFor(date, entry.data.media);
    if (date > day) continue;
    out.push({ date, text, themes, standsFor: entry.data.standsFor ?? [], when: entry.data.when, media });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The stream is linked from the homepage only once it can carry a reader. */
export function isLive(statements: Statement[]): boolean {
  return statements.length >= STREAM_THRESHOLD;
}

/** ISO 8601 week, e.g. "2026-W50". Weeks start on Monday and belong to the year of their Thursday. */
export function weekOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export interface Group {
  key: string;
  statements: Statement[];
}

/** Statements grouped by a key, groups and statements both in date order. */
export function groupBy(statements: Statement[], keyOf: (date: string) => string): Group[] {
  const groups: Group[] = [];
  for (const s of statements) {
    const key = keyOf(s.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.statements.push(s);
    else groups.push({ key, statements: [s] });
  }
  return groups;
}

/**
 * One statement per week or month: the one marked as standing for it,
 * else the last one made, which is where that stretch ended up.
 */
export function standing(statements: Statement[], level: Standing): Group[] {
  const keyOf = level === 'week' ? weekOf : monthOf;
  return groupBy(statements, keyOf).map(({ key, statements: inGroup }) => {
    const marked = inGroup.filter((s) => s.standsFor.includes(level));
    return { key, statements: [marked[marked.length - 1] ?? inGroup[inGroup.length - 1]] };
  });
}

/** Every theme with its statements in date order, most-used theme first. */
export function themes(statements: Statement[]): Group[] {
  const byTheme = new Map<string, Statement[]>();
  for (const s of statements) {
    for (const theme of s.themes) {
      if (!byTheme.has(theme)) byTheme.set(theme, []);
      byTheme.get(theme)!.push(s);
    }
  }
  return [...byTheme.entries()]
    .map(([key, list]) => ({ key, statements: list }))
    .sort((a, b) => b.statements.length - a.statements.length || a.key.localeCompare(b.key));
}

/** The statements either side of one day, for walking the journey. */
export function neighbours(statements: Statement[], date: string): { prev?: Statement; next?: Statement } {
  const i = statements.findIndex((s) => s.date === date);
  if (i < 0) return {};
  return { prev: statements[i - 1], next: statements[i + 1] };
}
