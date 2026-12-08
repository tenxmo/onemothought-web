// Checks every public media file must pass. A media file in this repository is
// published the moment it is pushed, so anything that says where or on what it
// was made has to be gone before it gets here.

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

export const LIMITS = {
  image: { bytes: 600_000 },
  audio: { bytes: 1_000_000, seconds: 30 },
  video: { bytes: 8_000_000, seconds: 30 },
};

const KIND = { '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image', '.m4a': 'audio', '.mp3': 'audio', '.mp4': 'video' };

// Container bookkeeping ffmpeg writes even with all metadata stripped.
const HARMLESS_TAGS = new Set(['encoder', 'major_brand', 'minor_version', 'compatible_brands', 'handler_name', 'vendor_id', 'language']);

export function kindOf(file) {
  return KIND[extname(file).toLowerCase()];
}

/** Metadata blocks embedded in an image: EXIF (camera, GPS), XMP, text chunks. */
export function imageMetadata(buf, ext) {
  const found = [];
  const e = ext.toLowerCase();
  if (e === '.jpg' || e === '.jpeg') {
    let i = 2;
    while (i + 4 <= buf.length && buf[i] === 0xff) {
      const marker = buf[i + 1];
      if (marker === 0xda || marker === 0xd9) break; // image data starts
      const size = buf.readUInt16BE(i + 2);
      const head = buf.subarray(i + 4, i + 4 + 32).toString('latin1');
      if (marker === 0xe1 && head.startsWith('Exif')) found.push('EXIF block');
      else if (marker === 0xe1) found.push('XMP block');
      else if (marker === 0xed) found.push('IPTC block');
      else if (marker === 0xfe) found.push('comment');
      i += 2 + size;
    }
  } else if (e === '.png') {
    let i = 8;
    while (i + 8 <= buf.length) {
      const size = buf.readUInt32BE(i);
      const type = buf.subarray(i + 4, i + 8).toString('latin1');
      if (['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type)) found.push(`${type} chunk`);
      if (type === 'IEND') break;
      i += 12 + size;
    }
  } else if (e === '.webp') {
    let i = 12;
    while (i + 8 <= buf.length) {
      const type = buf.subarray(i, i + 4).toString('latin1');
      const size = buf.readUInt32LE(i + 4);
      if (type === 'EXIF' || type === 'XMP ') found.push(`${type.trim()} chunk`);
      i += 8 + size + (size % 2);
    }
  }
  return found;
}

/** Tags in an ffprobe report that are not container bookkeeping. */
export function tagFindings(report) {
  const found = [];
  const scan = (tags, where) => {
    for (const key of Object.keys(tags ?? {})) {
      if (!HARMLESS_TAGS.has(key.toLowerCase())) found.push(`${where} tag "${key}"`);
    }
  };
  scan(report.format?.tags, 'file');
  for (const s of report.streams ?? []) scan(s.tags, `${s.codec_type} stream`);
  return found;
}

export function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { encoding: 'utf8' });
  return JSON.parse(out);
}

/** Every reason one file may not be published. Empty means it passes. */
export function checkFile(file, { ffprobe = probe } = {}) {
  const kind = kindOf(file);
  if (!kind) return [`not a kind of file the stream takes`];
  const problems = [];
  const { size } = statSync(file);
  const limit = LIMITS[kind];
  if (size > limit.bytes) problems.push(`${size} bytes is over the ${limit.bytes} limit for ${kind}`);
  if (kind === 'image') {
    problems.push(...imageMetadata(readFileSync(file), extname(file)));
    return problems;
  }
  let report;
  try {
    report = ffprobe(file);
  } catch (err) {
    return [...problems, `could not be read by ffprobe, so it is not cleared (${err.code ?? err.message})`];
  }
  problems.push(...tagFindings(report));
  const seconds = Number(report.format?.duration);
  if (!(seconds > 0)) problems.push('has no readable duration');
  else if (seconds > limit.seconds + 0.5) problems.push(`${seconds.toFixed(1)} s is over the ${limit.seconds} s limit`);
  if (kind === 'video' && (report.streams ?? []).some((s) => s.codec_type === 'audio')) {
    problems.push('video carries a sound track; sound goes through the audio path, where it is checked for speech');
  }
  return problems;
}

export function walk(root) {
  const out = [];
  const visit = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) visit(path);
      else out.push(relative(root, path));
    }
  };
  try { visit(root); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  return out;
}
