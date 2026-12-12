#!/usr/bin/env node
// Turn the ticked lines of a stream review note into stream files.
//
//   node scripts/stream-import.mjs <review-note.md> [--dry-run] [--replace]
//
// Each ticked line becomes src/content/stream/<date>.md. A line holding an
// email, phone number, address, private hostname or one of the private terms
// (~/.config/onemothought/private-terms.txt) is refused, and nothing is
// written. A day that already has a different statement is refused unless
// --replace is given.
//
// Writing a file is not publishing. Pushing is: this repository is public.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { findLeaks, loadSafePhrases, loadTerms, safePhrasesFor } from './lib/public-text.mjs';
import { approved, parseSeed, toStreamFile } from './lib/seed.mjs';

const args = process.argv.slice(2);
const note = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const replace = args.includes('--replace');
if (!note) {
  console.error('usage: stream-import.mjs <review-note.md> [--dry-run] [--replace]');
  process.exit(1);
}

const repo = resolve(new URL('..', import.meta.url).pathname);
const dir = process.env.STREAM_DIR ?? join(repo, 'src', 'content', 'stream');
const THEME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

let items;
try {
  items = approved(parseSeed(readFileSync(note, 'utf8')));
} catch (err) {
  console.error(`stream-import: ${err.message}`);
  process.exit(1);
}

const terms = loadTerms();
const safe = loadSafePhrases();
const problems = [];
const plan = [];
for (const item of items) {
  const where = `line ${item.line} (${item.date})`;
  for (const t of item.themes) if (!THEME.test(t)) problems.push(`${where}: theme "${t}" is not a lowercase slug`);
  if (item.themes.length > 3) problems.push(`${where}: more than 3 themes`);
  const file = join(dir, `${item.date}.md`);
  for (const hit of findLeaks(item.text, terms, safePhrasesFor(safe, relative(repo, file)))) problems.push(`${where}: ${hit.what}${hit.match ? ` "${hit.match}"` : ''}`);
  const body = toStreamFile(item);
  const current = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  if (current === body) plan.push({ item, file, action: 'unchanged' });
  else if (current !== undefined && !replace) problems.push(`${where}: ${item.date} already has a different statement (use --replace)`);
  else plan.push({ item, file, body, action: current === undefined ? 'new' : 'replaced' });
}

if (problems.length) {
  console.error(`stream-import: nothing written.\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}

for (const step of plan) {
  if (step.action !== 'unchanged' && !dryRun) writeFileSync(step.file, step.body);
  console.log(`${dryRun ? '(dry run) ' : ''}${step.action.padEnd(9)} ${step.item.date}  ${step.item.text.slice(0, 70)}${step.item.text.length > 70 ? '…' : ''}`);
}
const changed = plan.filter((s) => s.action !== 'unchanged').length;
console.log(`\n${items.length} ticked, ${changed} ${dryRun ? 'would change' : 'written'}, ${terms.length} private term(s) checked.`);
if (changed && !dryRun) console.log('Nothing is published until these files are pushed. Preview with: npm run build && npm run preview');
