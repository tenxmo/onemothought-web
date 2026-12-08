// Read a stream review note: ticked lines become statements.
//
//   - [x] **2026-10-31, 20:49** · "the quote"
//     themes: measurement, judgement · source: …
//
// The source pointer stays in the private note; it is not published.

const ITEM = /^- \[([ xX])\] \*\*(\d{4}-\d{2}-\d{2})(?:,\s*(\d{1,2}):(\d{2}))?\*\*\s*·\s*(.+)$/;
const QUOTED = /^["“](.*)["”]\s*$/s;

/** Part of the day for a recorded clock time. The clock time itself is never published. */
export function partOfDay(hour) {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

/** Every item in the note, ticked or not, with the line it starts on. */
export function parseSeed(text) {
  const lines = text.split('\n');
  const items = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = ITEM.exec(lines[i]);
    if (!m) continue;
    const [, mark, date, hh, , rest] = m;
    const quoted = QUOTED.exec(rest.trim());
    if (!quoted) throw new Error(`line ${i + 1}: the statement must be in quotes`);
    const next = lines[i + 1] ?? '';
    const themeMatch = /^\s+themes:\s*([^·]*)/.exec(next);
    const themes = themeMatch ? themeMatch[1].split(',').map((t) => t.trim()).filter(Boolean) : [];
    items.push({
      line: i + 1,
      ticked: mark !== ' ',
      date,
      when: hh === undefined ? undefined : partOfDay(Number(hh)),
      text: quoted[1].trim(),
      themes,
    });
  }
  return items;
}

/** The ticked items, refusing two for one day. */
export function approved(items) {
  const out = items.filter((i) => i.ticked);
  const seen = new Map();
  for (const item of out) {
    if (seen.has(item.date)) throw new Error(`lines ${seen.get(item.date)} and ${item.line}: two statements ticked for ${item.date}`);
    seen.set(item.date, item.line);
  }
  return out;
}

/** The stream file for one statement, in the format src/lib/stream.ts reads. */
export function toStreamFile(item) {
  const fm = [];
  if (item.themes.length) fm.push(`themes: [${item.themes.join(', ')}]`);
  if (item.when) fm.push(`when: ${item.when}`);
  const head = fm.length ? `---\n${fm.join('\n')}\n---\n\n` : '';
  return `${head}${item.text}\n`;
}
