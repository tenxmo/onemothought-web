// scripts/check-public-text.mjs end to end, in a scratch site with its own terms file. The
// surname is made up (Quillon): this repository is public, and the real terms stay private.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const SCRIPT = join(import.meta.dirname, 'check-public-text.mjs');
const TERMS = [
  'Quillon',
  'safe: Quillon Haus',
  'safe: Ada Quillon @ src/layouts/Base.astro',
  'safe: Ada Quillon @ src/pages/index.astro',
].join('\n');

function run(files) {
  const root = mkdtempSync(join(tmpdir(), 'cpt-'));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, dirname(path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    writeFileSync(join(root, 'terms.txt'), `${TERMS}\n`);
    const r = spawnSync(process.execPath, [SCRIPT, root], {
      encoding: 'utf8', env: { ...process.env, PUBLIC_TERMS_FILE: join(root, 'terms.txt') },
    });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const SITE = {
  'src/layouts/Base.astro': '<title>Ada Quillon | Notes</title>',
  'src/pages/index.astro': '<h1>Ada Quillon</h1><p>Builds Quillon Haus.</p>',
  'src/content/stream/2026-01-02.md': '---\nwhen: night\n---\nQuillon Haus shipped chore points today.\n',
};

test('the byline (where allowed) and the app name pass', () => {
  const r = run(SITE);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /0 problem\(s\)/);
});

test('the surname alone in a statement, and the byline outside its files, are refused', () => {
  const r = run({
    ...SITE,
    'src/content/stream/2026-01-03.md': '---\nwhen: night\n---\nPosted it in the Quillon family group chat.\n',
    'src/pages/work.astro': '<p>By Ada Quillon</p>',
  });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /src\/content\/stream\/2026-01-03\.md:4 {2}private term/);
  assert.match(r.out, /src\/pages\/work\.astro:1 {2}private term/);
  assert.match(r.out, /2 problem\(s\)/);
  assert.doesNotMatch(r.out, /Quillon/, 'terms are never echoed');
});

test("someone else's health in a statement is refused without echoing it", () => {
  const r = run({ ...SITE, 'src/content/stream/2026-01-04.md': "---\nwhen: night\n---\nhis mom's surgery got moved up\n" });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /2026-01-04\.md:4 {2}someone else's health$/m);
  assert.doesNotMatch(r.out, /surgery/);
});
