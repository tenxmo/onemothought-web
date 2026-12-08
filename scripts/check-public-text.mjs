#!/usr/bin/env node
// Fail when public text holds an email, phone number, IP, private hostname,
// home path, street address, or one of the owner's private terms.
// Usage: node scripts/check-public-text.mjs [repo-root]

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findLeaks, lineOf, loadTerms, publicFiles } from './lib/public-text.mjs';

// Kinds of hit a file may carry on purpose: the privacy page must give a contact
// address (Google's OAuth consent screen links to it).
const ALLOWED_KINDS = { 'src/pages/privacy.astro': ['email address'] };

const root = process.argv[2] ?? '.';
const terms = loadTerms();
let count = 0;
for (const file of publicFiles(root)) {
  const text = readFileSync(join(root, file), 'utf8');
  for (const hit of findLeaks(text, terms)) {
    if ((ALLOWED_KINDS[file] ?? []).includes(hit.what)) continue;
    count += 1;
    console.error(`✕ ${file}:${lineOf(text, hit.at)}  ${hit.what}${hit.match ? `: ${hit.match}` : ''}`);
  }
}
console.log(`public text: ${publicFiles(root).length} file(s), ${terms.length} private term(s) loaded, ${count} problem(s)`);
process.exit(count ? 1 : 0);
