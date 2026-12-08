#!/usr/bin/env node
// Check every file under the stream's media folder: no metadata, within size and length.
// Usage: node scripts/check-stream-media.mjs [folder]   (default: public/media/stream)

import { join } from 'node:path';
import { checkFile, walk } from './lib/media-check.mjs';

const root = process.argv[2] ?? 'public/media/stream';
const files = walk(root);
let bad = 0;
for (const file of files) {
  const problems = checkFile(join(root, file));
  if (problems.length) {
    bad += 1;
    console.error(`✕ ${file}`);
    for (const p of problems) console.error(`    ${p}`);
  }
}
console.log(`${files.length} media file(s) checked, ${bad} with problems`);
process.exit(bad ? 1 : 0);
