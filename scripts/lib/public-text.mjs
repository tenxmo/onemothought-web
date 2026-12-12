// What must never appear in public text. Generic patterns live here; the
// owner's own terms (names, hosts, employers) live OUTSIDE this public
// repository, one per line, in ~/.config/onemothought/private-terms.txt
// (or PUBLIC_TERMS_FILE). Lines starting with # are comments.
//
// `term @ path` allows that one term in that one file and nowhere else, for
// text that is public on purpose. The exemption is as private as the term.
//
// `safe: phrase` lets a private term through when it is part of that whole
// phrase (any case, any spacing, an optional 's), as the chores app's name lets
// the surname through while the surname alone stays private. `safe: phrase @
// path` does so in that one file only (a byline, say). Safe phrases are as
// private as the terms, so they live in the same file.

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
  // A close person and a medical word in one sentence: someone else's health,
  // private at every tier. Family words are ones code never uses ("parent" and
  // "child" processes are not people); work and friends count only with "my",
  // "our", "his", "her" or "their". Reported, never echoed.
  { name: "someone else's health", re: someoneElsesHealth(), echo: false },
];

function someoneElsesHealth() {
  const family = String.raw`wife|husband|spouse|girlfriend|boyfriend|sons?|daughters?|kids|mom|mommy|mother|dad|daddy|father|brothers?|sisters?|siblings?|aunt|auntie|uncle|cousins?|niece|nephew|grandma|grandpa|grandmother|grandfather|grandparents?|granny|in-?laws?|stepmom|stepdad|stepson|stepdaughter`;
  const near = String.raw`(?:my|our|his|her|their)\s+(?:partner|parents?|child|children|baby|friends?|best friend|boss|coworkers?|colleagues?|neighbou?rs?|manager)`;
  const person = String.raw`(?:\b(?:${family})\b|\b${near}\b)(?:['’]s)?`;
  const medical = String.raw`\b(?:doctors?|physician|hospital(?:ized)?|clinic|urgent care|emergency room|diagnos\w*|symptoms?|medications?|meds|prescription|prescribed|pharmacy|therapy|therapist|counseling|psychiatr\w*|surger(?:y|ies)|operation|illness|sick|cancer|tumou?r|diabet\w*|asthma|allerg\w*|anxiety|depression|adhd|autis\w*|bipolar|blood (?:pressure|test|work|sugar)|pregnan\w*|miscarr\w*|dentist|pediatrician|chemo\w*|biopsy|stroke|heart attack|rehab|addict\w*|funeral|died|passed away|hospice)\b`;
  return new RegExp(String.raw`${person}[^.!?\n]{0,60}?${medical}|${medical}[^.!?\n]{0,40}?${person}`, 'giu');
}

export const DEFAULT_TERMS_FILE = join(homedir(), '.config', 'onemothought', 'private-terms.txt');

function readTermLines(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (err) { if (err.code === 'ENOENT') return []; throw err; }
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

const SAFE_PREFIX = /^safe:\s*/i;

/** The owner's private terms, or [] when the file is absent (as on CI and Vercel). */
export function loadTerms(file = process.env.PUBLIC_TERMS_FILE ?? DEFAULT_TERMS_FILE) {
  return readTermLines(file).filter((l) => !l.includes(' @ ') && !SAFE_PREFIX.test(l));
}

/** `safe: phrase [@ path]` lines, as [{ phrase, path }] (path null when global). */
export function loadSafePhrases(file = process.env.PUBLIC_TERMS_FILE ?? DEFAULT_TERMS_FILE) {
  return readTermLines(file).filter((l) => SAFE_PREFIX.test(l)).map((l) => {
    const rest = l.replace(SAFE_PREFIX, '');
    const at = rest.indexOf(' @ ');
    return at < 0 ? { phrase: rest.trim(), path: null } : { phrase: rest.slice(0, at).trim(), path: rest.slice(at + 3).trim() };
  }).filter((s) => s.phrase);
}

/** The phrases safe in `path`: the global ones, plus that file's own. */
export function safePhrasesFor(safe, path = null) {
  return safe.filter((s) => s.path === null || s.path === path).map((s) => s.phrase);
}

/** `term @ path` exemptions, as a map from path to the terms allowed there. */
export function loadExemptions(file = process.env.PUBLIC_TERMS_FILE ?? DEFAULT_TERMS_FILE) {
  const out = {};
  for (const line of readTermLines(file)) {
    const at = line.indexOf(' @ ');
    if (at < 0 || SAFE_PREFIX.test(line)) continue;
    const path = line.slice(at + 3).trim();
    (out[path] ??= []).push(line.slice(0, at).trim());
  }
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const WORD_EDGE = { before: '(?<![\\p{L}\\p{N}])', after: '(?![\\p{L}\\p{N}])' };

/** Where each safe phrase stands in `text`, as [start, end) spans. */
function safeSpans(text, safe) {
  if (!safe.length) return [];
  const alts = safe.map((p) => p.split(/\s+/).map(escape).join('\\s+')).sort((a, b) => b.length - a.length);
  const re = new RegExp(`${WORD_EDGE.before}(?:${alts.join('|')})(?:['’]s)?${WORD_EDGE.after}`, 'giu');
  return [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
}

/**
 * Every hit in `text`: generic patterns, then private terms as whole words,
 * case-insensitive. The hit for a private term is reported as "private term",
 * never echoed, so a CI log cannot leak the list. A term inside one of the
 * `safe` phrases is not a hit.
 */
export function findLeaks(text, terms = [], safe = []) {
  const hits = [];
  for (const { name, re, echo = true } of PATTERNS) {
    for (const m of text.matchAll(re)) hits.push({ what: name, match: echo ? m[0] : undefined, at: m.index });
  }
  const spans = safeSpans(text, safe);
  const inSafe = (at, end) => spans.some(([s, e]) => s <= at && end <= e);
  for (const term of terms) {
    const re = new RegExp(`${WORD_EDGE.before}${escape(term)}${WORD_EDGE.after}`, 'giu');
    for (const m of text.matchAll(re)) {
      if (!inSafe(m.index, m.index + m[0].length)) hits.push({ what: 'private term', match: undefined, at: m.index });
    }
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
