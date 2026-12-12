#!/usr/bin/env node
// Fail when public text holds an email, phone number, IP, private hostname,
// home path, street address, someone else's health, or one of the owner's
// private terms (unless it stands inside one of the owner's safe phrases).
// Usage: node scripts/check-public-text.mjs [repo-root]

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findLeaks, lineOf, loadExemptions, loadSafePhrases, loadTerms, publicFiles, safePhrasesFor } from './lib/public-text.mjs';

// Kinds of hit a file may carry on purpose: the privacy page must give a contact
// address (Google's OAuth consent screen links to it).
const ALLOWED_KINDS = { 'src/pages/privacy.astro': ['email address'] };

const root = process.argv[2] ?? '.';
const terms = loadTerms();
const exempt = loadExemptions();
const safe = loadSafePhrases();
let count = 0;
let excused = 0;
for (const file of publicFiles(root)) {
  const text = readFileSync(join(root, file), 'utf8');
  const allowedHere = new Set((exempt[file] ?? []).map((t) => t.toLowerCase()));
  const termsHere = terms.filter((t) => !allowedHere.has(t.toLowerCase()));
  const safeHere = safePhrasesFor(safe, file);
  excused += terms.length - termsHere.length ? findLeaks(text, terms, safeHere).length - findLeaks(text, termsHere, safeHere).length : 0;
  for (const hit of findLeaks(text, termsHere, safeHere)) {
    if ((ALLOWED_KINDS[file] ?? []).includes(hit.what)) continue;
    count += 1;
    console.error(`✕ ${file}:${lineOf(text, hit.at)}  ${hit.what}${hit.match ? `: ${hit.match}` : ''}`);
  }
}
console.log(`public text: ${publicFiles(root).length} file(s), ${terms.length} private term(s) loaded, ${count} problem(s)${excused ? `, ${excused} allowed by a term @ file exemption` : ''}`);
process.exit(count ? 1 : 0);
