// Verse: quotes by him and by Claude, interleaved, each line carrying who said it.
// Pure functions only (no Astro imports) so `node --test` can run them.

import { today } from './stream.ts';

export const VERSE_THRESHOLD = 3;
export type Voice = 'me' | 'claude';

export interface Line {
  by: Voice;
  text: string;
}

export interface RawVerse {
  id: string;
  body?: string;
  data: { date: string; title?: string; note?: string };
}

export interface Verse {
  id: string;
  date: string;
  title?: string;
  note?: string;
  stanzas: Line[][];
}

const LINE = /^(me|claude):\s+(\S.*)$/;

/**
 * Parse a verse body: one quote per line, `me: …` or `claude: …`, a blank line
 * between stanzas. A line with no voice fails, so nothing unattributed gets in.
 */
export function parseVerse(id: string, body: string): Line[][] {
  const stanzas: Line[][] = [];
  let current: Line[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) {
      if (current.length) stanzas.push(current);
      current = [];
      continue;
    }
    const match = LINE.exec(line);
    if (!match) throw new Error(`verse: ${id}: every line starts with "me: " or "claude: " (got "${line.slice(0, 40)}")`);
    current.push({ by: match[1] as Voice, text: match[2].trim() });
  }
  if (current.length) stanzas.push(current);
  const voices = new Set(stanzas.flat().map((l) => l.by));
  if (voices.size < 2) throw new Error(`verse: ${id} needs lines by both me and claude`);
  return stanzas;
}

/** Validate every verse and return those dated on or before `day`, newest first. */
export function publishedVerses(raw: RawVerse[], day: string = today()): Verse[] {
  const out: Verse[] = [];
  for (const entry of raw) {
    const stanzas = parseVerse(entry.id, entry.body ?? '');
    if (entry.data.date > day) continue;
    out.push({ id: entry.id, date: entry.data.date, title: entry.data.title, note: entry.data.note, stanzas });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function versesLive(verses: Verse[]): boolean {
  return verses.length >= VERSE_THRESHOLD;
}
