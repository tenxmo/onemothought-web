#!/usr/bin/env node
// Make one recording, photo or video ready for the stream.
//
//   node scripts/stream-media.mjs <date> <room|voice|image|video> <input> [--start 12] [--seconds 20] [--name desk]
//
// It cuts and re-encodes the input, removes every piece of metadata (place,
// device, time), checks the result, and writes it to a staging folder OUTSIDE
// this repository. Nothing is published until the file is copied into
// public/media/stream/<date>/ and pushed; the tool prints that command.
//
// Room sound must hold no speech. The tool transcribes the clip on this
// machine and refuses it if any words come back.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { LIMITS, checkFile } from './lib/media-check.mjs';

const STAGING = process.env.STREAM_STAGING ?? join(homedir(), 'stream-staging');
const STT_URL = process.env.STREAM_STT_URL ?? 'http://127.0.0.1:8179';
const AGENT = ['CLAUDECODE', 'AI_AGENT', 'OMT_AGENT'].some((k) => process.env[k]);

function fail(message) {
  console.error(`stream-media: ${message}`);
  process.exit(1);
}

const [date, mode, input, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--i-listened') flags.listened = true;
  else if (rest[i].startsWith('--')) { flags[rest[i].slice(2)] = rest[i + 1]; i += 1; }
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !['room', 'voice', 'image', 'video'].includes(mode) || !input) {
  fail('usage: stream-media.mjs <YYYY-MM-DD> <room|voice|image|video> <input> [--start s] [--seconds s] [--name word] [--i-listened]');
}
const repo = resolve(new URL('..', import.meta.url).pathname);
if (resolve(STAGING).startsWith(repo + sep) || resolve(STAGING) === repo) {
  fail('the staging folder is inside the repository; set STREAM_STAGING to a folder outside it');
}
const name = flags.name ?? mode;
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) fail('--name must be a lowercase word');

const ffmpeg = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const STRIP = ['-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact'];
const outDir = join(STAGING, date);
mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'stream-media-'));
const start = Number(flags.start ?? 0);

/** Words the local transcriber hears in a clip, with its bracketed non-speech notes removed. */
function wordsHeard(file) {
  const wav = join(work, 'check.wav');
  ffmpeg(['-i', file, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  let reply;
  try {
    reply = execFileSync('curl', ['-sS', '-m', '180', '-F', `file=@${wav}`, '-F', 'response_format=json', `${STT_URL}/v1/audio/transcriptions`], { encoding: 'utf8' });
  } catch {
    return { error: `the transcriber at ${STT_URL} did not answer` };
  }
  let text;
  try { text = JSON.parse(reply).text; } catch { /* handled below */ }
  if (typeof text !== 'string') return { error: `the transcriber answered without a transcript: ${reply.slice(0, 200)}` };
  const words = text.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, ' ').replace(/[^\p{L}\p{N}' ]/gu, ' ').trim().replace(/\s+/g, ' ');
  return { words };
}

let out;
let snippet;
try {
  if (mode === 'room' || mode === 'voice') {
    const seconds = Math.min(Number(flags.seconds ?? LIMITS.audio.seconds), LIMITS.audio.seconds);
    out = join(outDir, `${name}.m4a`);
    const fade = Math.max(seconds - 0.4, 0);
    ffmpeg(['-ss', String(start), '-t', String(seconds), '-i', input, '-vn',
      '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.3,afade=t=out:st=${fade}:d=0.4`,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '96k', ...STRIP, out]);
    if (mode === 'room') {
      const heard = wordsHeard(out);
      if (heard.error) {
        rmSync(out);
        fail(`${heard.error}. Room sound is not cleared without the speech check, so nothing was written.`);
      }
      if (heard.words) {
        if (flags.listened && !AGENT) {
          console.log(`The transcriber heard: "${heard.words}". Kept because you say you listened and it holds no speech.`);
        } else {
          rmSync(out);
          fail(`the transcriber heard words in this clip: "${heard.words}". Nothing was written.\n` +
            '  Pick another stretch with --start, or, if you have listened and it is not speech, run it again yourself with --i-listened.');
        }
      } else {
        console.log('Speech check: no words heard.');
      }
    }
    snippet = `  - kind: audio\n    src: ${name}.m4a\n    role: ${mode}`;
  } else if (mode === 'image') {
    out = join(outDir, `${name}.jpg`);
    const flat = join(work, 'flat.jpg');
    // sips reads HEIC and applies the photo's rotation; ffmpeg then re-encodes without any metadata.
    execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '1600', input, '--out', flat], { stdio: 'ignore' });
    ffmpeg(['-i', flat, '-q:v', '4', ...STRIP, out]);
    snippet = `  - kind: image\n    src: ${name}.jpg\n    alt: ""   # say what it shows`;
  } else {
    const seconds = Math.min(Number(flags.seconds ?? 15), LIMITS.video.seconds);
    out = join(outDir, `${name}.mp4`);
    ffmpeg(['-ss', String(start), '-t', String(seconds), '-i', input, '-an',
      '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-crf', '27', '-preset', 'medium', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', ...STRIP, out]);
    snippet = `  - kind: video\n    src: ${name}.mp4\n    alt: ""   # say what it shows`;
  }

  const problems = checkFile(out);
  if (problems.length) {
    rmSync(out);
    fail(`the result did not pass the checks, so it was removed:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(`Ready: ${out} (${statSync(out).size} bytes, metadata removed)`);
console.log('\nLook at it or listen to it. To publish, add this to the statement\'s frontmatter:\n');
console.log(`media:\n${snippet}`);
console.log(`\nand copy the file in:\n\n  mkdir -p public/media/stream/${date} && cp "${out}" public/media/stream/${date}/\n`);
