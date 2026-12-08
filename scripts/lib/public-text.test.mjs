import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findLeaks, loadExemptions, loadTerms } from './public-text.mjs';

const kinds = (text, terms) => findLeaks(text, terms).map((h) => h.what);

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
