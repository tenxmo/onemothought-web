#!/usr/bin/env node
// Turn a Claude Code conversation into verse candidates: every line he typed and
// every sentence Claude wrote, in order, each labelled me: or claude:.
//
//   node scripts/verse-candidates.mjs <transcript.jsonl> --out <file.md> [--date YYYY-MM-DD]
//
// The output is already in verse format. Delete the lines you don't want; what
// is left is a verse. Lines that trip the public-text check are left out, and
// their count is noted at the top.
//
// The output must be outside this repository (it holds a whole private
// conversation). Like convarc, it refuses to label anyone's words "me" when run
// under an agent, except on the synthetic test fixtures.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { findLeaks, loadTerms } from './lib/public-text.mjs';
import { parseJsonl, turns } from './lib/transcript.mjs';

const fail = (m) => { console.error(`verse-candidates: ${m}`); process.exit(1); };
const args = process.argv.slice(2);
const input = args.find((a, i) => !a.startsWith('--') && !['--out', '--date'].includes(args[i - 1]));
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const out = flag('--out');
if (!input || !out) fail('usage: verse-candidates.mjs <transcript.jsonl> --out <file.md> [--date YYYY-MM-DD]');

const repo = resolve(new URL('..', import.meta.url).pathname);
const fixtures = resolve(repo, 'tests', 'fixtures') + sep;
const AGENT = ['CLAUDECODE', 'AI_AGENT', 'OMT_AGENT'].some((k) => process.env[k]);
if (AGENT && !resolve(input).startsWith(fixtures)) {
  fail('refusing under an agent: only he labels his own words. Run it yourself, outside Claude Code.');
}
if (resolve(out).startsWith(repo + sep) && !AGENT) fail('--out is inside the public repository; write it to your vault instead');

const records = parseJsonl(readFileSync(input, 'utf8'));
const date = flag('--date') ?? (records.find((r) => r.timestamp)?.timestamp ?? new Date().toISOString()).slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD');

const terms = loadTerms();
let dropped = 0;
// Checked on whole lines, before sentence splitting, and again on each line written.
const clean = (line) => {
  const ok = findLeaks(line, terms).length === 0;
  if (!ok) dropped += 1;
  return ok;
};
const stanzas = turns(records, clean)
  .map(({ by, lines }) => lines.filter(clean).map((line) => `${by}: ${line}`))
  .filter((stanza) => stanza.length);

const counts = { me: 0, claude: 0 };
for (const line of stanzas.flat()) counts[line.startsWith('me:') ? 'me' : 'claude'] += 1;

const body = [
  '---',
  `date: ${date}`,
  'title: ""',
  `note: "Candidates from one conversation: ${counts.me} lines by me, ${counts.claude} by claude, ${dropped} left out by the public-text check. Delete what you don't want; keep each line exactly as it is."`,
  '---',
  ...stanzas.flatMap((s, i) => (i ? ['', ...s] : s)),
  '',
].join('\n');
writeFileSync(out, body);
console.log(`Wrote ${out}: ${stanzas.length} turns, ${counts.me} lines by me, ${counts.claude} by claude, ${dropped} left out.`);
console.log('Cut it down, then copy it to src/content/verse/<name>.md. The build checks voices and leaks again.');
