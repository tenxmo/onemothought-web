// The file-system side of the stream's media check. Runs at build time only.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { reconcile } from './media.ts';
import type { Statement } from './stream.ts';

const root = process.env.STREAM_FIXTURES ? 'tests/fixtures/media/stream' : 'public/media/stream';

function filesUnder(dir: string, prefix = ''): string[] {
  let names: string[];
  try { names = readdirSync(dir).sort(); } catch { return []; }
  return names.flatMap((name) => {
    if (name === '.DS_Store') return [];
    const path = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    return statSync(path).isDirectory() ? filesUnder(path, rel) : [rel];
  });
}

/**
 * Fail the build when a statement names a file that is not there, or a media
 * file exists that no statement names. `everyStatement` must include held-back
 * days: their files are public from the push, so they must be accounted for too.
 */
export function assertMediaMatches(everyStatement: Statement[]): void {
  const named = everyStatement.flatMap((s) => s.media.map((m) => ({ date: s.date, src: m.src })));
  const problems = reconcile(named, filesUnder(root));
  if (problems.length) throw new Error(`stream media in ${root}:\n  ${problems.join('\n  ')}`);
}
