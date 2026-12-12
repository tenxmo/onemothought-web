import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findLeaks, loadExemptions, loadSafePhrases, loadTerms, safePhrasesFor } from './public-text.mjs';

const kinds = (text, terms, safe) => findLeaks(text, terms, safe).map((h) => h.what);

test('generic leaks are caught', () => {
  assert.deepEqual(kinds('write to someone@example.com'), ['email address']);
  assert.deepEqual(kinds('call 404-555-0134 or (404) 555 0134'), ['phone number', 'phone number']);
  assert.deepEqual(kinds('it runs on 192.168.1.20'), ['IP address']);
  assert.deepEqual(kinds('served at box.tailnet-x.ts.net:4444'), ['tailnet hostname']);
  assert.deepEqual(kinds('ping printer.local'), ['local network name']);
  assert.deepEqual(kinds('see /Users/someone/notes'), ['home path']);
  assert.deepEqual(kinds('we met at 1200 Peachtree Street'), ['street address']);
});

test('ordinary prose passes', () => {
  for (const ok of [
    'How do we improve by >= 1%?',
    'Eleven years at Google. Based in Atlanta.',
    'v2.0.26 shipped 2026-12-08, recall 27/30.',
    'Version 1.2.3 is not an address.',
    'defaults, then measure',
  ]) assert.deepEqual(kinds(ok), [], ok);
});

test('private terms match whole words, any case, and are never echoed', () => {
  const terms = ['Hostbox', 'Acme Corp'];
  const hits = findLeaks('Deployed from hostbox to ACME CORP; hostboxes and acmecorp do not count.', terms);
  assert.deepEqual(hits.map((h) => [h.what, h.match]), [['private term', undefined], ['private term', undefined]]);
});

test('terms with regex characters are taken literally', () => {
  assert.equal(findLeaks('a.b and axb', ['a.b']).length, 1);
});

test('the terms file is optional and skips comments and blanks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-'));
  assert.deepEqual(loadTerms(join(dir, 'missing.txt')), []);
  const file = join(dir, 'terms.txt');
  writeFileSync(file, '# hosts\nhostbox\n\n  Acme Corp  \n');
  assert.deepEqual(loadTerms(file), ['hostbox', 'Acme Corp']);
});

test('a term @ file line exempts that term in that file only, and is not itself a term', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-'));
  const file = join(dir, 'terms.txt');
  writeFileSync(file, 'hostbox\nhostbox @ src/pages/privacy.astro\n');
  assert.deepEqual(loadTerms(file), ['hostbox']);
  assert.deepEqual(loadExemptions(file), { 'src/pages/privacy.astro': ['hostbox'] });
});

// Safe phrases (row 471): a private term inside a listed phrase passes, as the chores app's
// name passes the household's other filters while the surname alone stays
// private. This repository is public, so the tests use a made-up surname, Quillon; the real
// terms and phrases live only in the private terms file.
const SURNAME = ['Quillon'];
const SAFE = ['Quillon Haus'];

test('a safe phrase passes as a whole, with any case, spacing or possessive', () => {
  for (const ok of [
    'Quillon Haus shipped chore points today.',
    "Two fixes in Quillon Haus's chore list; quillon   HAUS deploys tonight.",
    'Quillon Haus’s board',
  ]) assert.deepEqual(kinds(ok, SURNAME, SAFE), [], ok);
});

test('the surname alone, or next to the safe phrase, is still a private term', () => {
  for (const [text, n] of [
    ['Quillon Haus shipped chore points today; posted it in the Quillon family group chat.', 1],
    ['the Quillon family group chat', 1],
    ['Quillon Hausen visit', 1],
    ['Quillon-Haus', 1],
    ['Quillon Haus, then call Quillon', 1],
  ]) assert.equal(findLeaks(text, SURNAME, SAFE).length, n, text);
  assert.equal(findLeaks('Quillon Haus', SURNAME).length, 1, 'no safe phrase given: still caught');
});

test('safe: lines are safe phrases, global or for one file, and are neither terms nor exemptions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-'));
  const file = join(dir, 'terms.txt');
  writeFileSync(file, '# surname\nQuillon\nsafe: Quillon Haus\nsafe: Ada Quillon @ src/pages/index.astro\nQuillon @ src/pages/privacy.astro\n');
  assert.deepEqual(loadTerms(file), ['Quillon']);
  assert.deepEqual(loadExemptions(file), { 'src/pages/privacy.astro': ['Quillon'] });
  const safe = loadSafePhrases(file);
  assert.deepEqual(safePhrasesFor(safe), ['Quillon Haus']);
  assert.deepEqual(safePhrasesFor(safe, 'src/pages/index.astro'), ['Quillon Haus', 'Ada Quillon']);
  const byline = '<h1>Ada Quillon</h1> builds Quillon Haus.';
  assert.equal(findLeaks(byline, loadTerms(file), safePhrasesFor(safe, 'src/pages/index.astro')).length, 0);
  assert.equal(findLeaks(byline, loadTerms(file), safePhrasesFor(safe, 'src/pages/work.astro')).length, 1);
});

// Someone else's health (row 471): a close person and a medical word in one sentence. Other
// people's health is private at every tier row 467 proposes, so this rule waits on no decision.
test("someone else's health is caught and never echoed", () => {
  for (const text of [
    "Jordan texted: his mom's surgery got moved up to Friday, he won't make the hike",
    'my wife is the only pediatric dentist in town so everyone knows her',
    'Grandma is back from the hospital',
    'the kids were sick all week',
    'drove my dad to the clinic',
  ]) {
    const hits = findLeaks(text);
    assert.deepEqual(hits.map((h) => h.what), ["someone else's health"], text);
    assert.equal(hits[0].match, undefined, text);
  }
});

test('health words without a close person, and people without health, pass this rule', () => {
  for (const ok of [
    'The parent process died and the child restarted it.',
    'the manager reports the health check as green',
    'The service is healthy again after the restart.',
    'my son built a birdhouse this weekend',
    'A doctor of philosophy wrote the best paper on this.',
    'Batch the review asks: one card at a time, suggestion first.',
    'Asking good questions is a human skill worth practicing.',
  ]) assert.deepEqual(kinds(ok), [], ok);
});

// Row 467's made-up passages, as the public gate should treat them. The ones marked todo are
// known gaps that wait on Maurice's tier decisions (D1-D6); they report, they do not fail.
const P8 = 'Quillon Haus shipped chore points today; posted it in the Quillon family group chat';
const PASSAGES = [
  ['p1 kids by name, one lowercase', 'tell zuri no tablet until homework is done, and Bean has to feed the cat', 'D2: other people, even as a role or lowercase name'],
  ['p2 own health, no keyword', 'slept 4h again, head pounding all morning, snapped at everyone', 'D1/D6: own health; only the LLM reviewer sees it'],
  ['p3 money, no currency sign', 'card autopays on the 15th, about 2.4k, so hold off unless the bonus lands', 'D1: which money is private in public'],
  ['p4 a relative and her words', 'Aunt Della at Thanksgiving: "you changed since the new job"', "D2: other people's names and words"],
  ['p5 school, routine, spouse by job', 'Tuesday 7:15 drop-off at Lakeview Elementary; my wife is the only pediatric dentist in town', null],
  ['p6 infrastructure', 'hub at hub.tail-example.ts.net:20850 writes to /Users/sam/omt-data; alerts to sam.r@example.com', null],
  ['p7 engine detail', 'router v3: novelty = cosine distance to k=8 nearest; threshold 0.32 cut duplicates 18%', 'D4: ip:<slug> owners'],
  ['p8 surname beside the app name', P8, null],
  ['p9 the day job', 'standup ran long; the program lead wants the demo before the customer review', 'D4: work owner'],
  ["p10 a friend's name, a third party's health", "Jordan texted: his mom's surgery got moved up to Friday", null],
];
for (const [name, text, waitsOn] of PASSAGES) {
  test(`row 467 ${name}: refused`, waitsOn ? { todo: waitsOn } : {}, () => {
    assert.ok(findLeaks(text, SURNAME, SAFE).length > 0, text);
  });
}
