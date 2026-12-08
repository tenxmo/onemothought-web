// What must never appear in public text. Generic patterns live here; the
// owner's own terms (names, hosts, employers) live OUTSIDE this public
// repository, one per line, in ~/.config/onemothought/private-terms.txt
// (or PUBLIC_TERMS_FILE). Lines starting with # are comments.
//
// `term @ path` allows that one term in that one file and nowhere else, for
// text that is public on purpose. The exemption is as private as the term.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

export const PATTERNS = [
  { name: 'email address', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { name: 'phone number', re: /(?<!\d)(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g },
  { name: 'IP address', re: /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g },
  { name: 'tailnet hostname', re: /\b[a-z0-9-]+\.ts\.net\b/gi },
  { name: 'local network name', re: /\b[a-z0-9-]+\.(?:local|lan|internal|home\.arpa)\b/gi },
  { name: 'home path', re: /(?:\/Users\/|\/home\/|~\/)[A-Za-z0-9._-]+/g },
  { name: 'street address', re: /\b\d{2,6}\s+(?:[A-Z][a-z]+\s){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Dr|Drive|Ln|Lane|Ct|Court|Way|Pl|Place)\b\.?/g },
];

export const DEFAULT_TERMS_FILE = join(homedir(), '.config', 'onemothought', 'private-terms.txt');

function readTermLines(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (err) { if (err.code === 'ENOENT') return []; throw err; }
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** The owner's private terms, or [] when the file is absent (as on CI and Vercel). */
export function loadTerms(file = process.env.PUBLIC_TERMS_FILE ?? DEFAULT_TERMS_FILE) {
  return readTermLines(file).filter((l) => !l.includes(' @ '));
}

/** `term @ path` exemptions, as a map from path to the terms allowed there. */
export function loadExemptions(file = process.env.PUBLIC_TERMS_FILE ?? DEFAULT_TERMS_FILE) {
  const out = {};
  for (const line of readTermLines(file)) {
    const at = line.indexOf(' @ ');
    if (at < 0) continue;
    const path = line.slice(at + 3).trim();
    (out[path] ??= []).push(line.slice(0, at).trim());
  }
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every hit in `text`: generic patterns, then private terms as whole words,
 * case-insensitive. The hit for a private term is reported as "private term",
 * never echoed, so a CI log cannot leak the list.
 */
export function findLeaks(text, terms = []) {
  const hits = [];
  for (const { name, re } of PATTERNS) {
    for (const m of text.matchAll(re)) hits.push({ what: name, match: m[0], at: m.index });
  }
  for (const term of terms) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}])`, 'giu');
    for (const m of text.matchAll(re)) hits.push({ what: 'private term', match: undefined, at: m.index });
  }
  return hits.sort((a, b) => a.at - b.at);
}

export function lineOf(text, at) {
  return text.slice(0, at).split('\n').length;
}

/** Files whose words reach the public: content, and the pages' own text. */
export function publicFiles(root) {
  const out = [];
  const visit = (dir) => {
    let names;
    try { names = readdirSync(dir).sort(); } catch { return; }
    for (const name of names) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) visit(path);
      else if (/\.(md|mdx|astro)$/.test(name) && name !== 'README.md') out.push(relative(root, path));
    }
  };
  visit(join(root, 'src', 'content'));
  visit(join(root, 'src', 'pages'));
  visit(join(root, 'src', 'components'));
  return out;
}
