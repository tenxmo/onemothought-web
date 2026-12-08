import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFile, imageMetadata, kindOf, tagFindings, walk } from './media-check.mjs';

const seg = (marker, body) => {
  const b = Buffer.from(body, 'latin1');
  const head = Buffer.alloc(4);
  head[0] = 0xff; head[1] = marker; head.writeUInt16BE(b.length + 2, 2);
  return Buffer.concat([head, b]);
};
const jpeg = (...segments) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments, Buffer.from([0xff, 0xda, 0, 2, 0xff, 0xd9])]);

test('a JPEG with EXIF, XMP, IPTC or a comment is caught; a bare one passes', () => {
  assert.deepEqual(imageMetadata(jpeg(seg(0xe0, 'JFIF\0')), '.jpg'), []);
  assert.deepEqual(imageMetadata(jpeg(seg(0xe0, 'JFIF\0'), seg(0xe1, 'Exif\0\0GPS')), '.jpg'), ['EXIF block']);
  assert.deepEqual(imageMetadata(jpeg(seg(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x/>')), '.jpeg'), ['XMP block']);
  assert.deepEqual(imageMetadata(jpeg(seg(0xed, 'Photoshop 3.0\0'), seg(0xfe, 'made at home')), '.jpg'), ['IPTC block', 'comment']);
});

test('a PNG with text or EXIF chunks is caught', () => {
  const chunk = (type, size = 0) => {
    const b = Buffer.alloc(12 + size);
    b.writeUInt32BE(size, 0); b.write(type, 4, 'latin1');
    return b;
  };
  const sig = Buffer.alloc(8);
  assert.deepEqual(imageMetadata(Buffer.concat([sig, chunk('IHDR', 13), chunk('IDAT', 4), chunk('IEND')]), '.png'), []);
  assert.deepEqual(imageMetadata(Buffer.concat([sig, chunk('IHDR', 13), chunk('eXIf', 6), chunk('tEXt', 3), chunk('IEND')]), '.png'), ['eXIf chunk', 'tEXt chunk']);
});

test('only container bookkeeping tags are allowed', () => {
  assert.deepEqual(tagFindings({ format: { tags: { major_brand: 'M4A ', encoder: 'Lavf' } }, streams: [{ codec_type: 'audio', tags: { handler_name: 'SoundHandler', language: 'und' } }] }), []);
  assert.deepEqual(
    tagFindings({ format: { tags: { location: '+33-084/', creation_time: 'x' } }, streams: [{ codec_type: 'video', tags: { 'com.apple.quicktime.model': 'iPhone' } }] }),
    ['file tag "location"', 'file tag "creation_time"', 'video stream tag "com.apple.quicktime.model"'],
  );
});

test('an unreadable audio file is not cleared', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mc-'));
  const file = join(dir, 'x.m4a');
  writeFileSync(file, 'not audio');
  const problems = checkFile(file, { ffprobe: () => { throw new Error('boom'); } });
  assert.match(problems.join('\n'), /not cleared/);
  assert.equal(kindOf('x.wav'), undefined);
  assert.deepEqual(walk(join(dir, 'nowhere')), []);
});

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

test('ffmpeg round trip: tagged files fail, stripped files pass, long or sounding video fails', { skip: !hasFfmpeg && 'ffmpeg not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mc-'));
  const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
  const noise = ['-f', 'lavfi', '-i', 'anoisesrc=d=2:a=0.05'];
  ff(...noise, '-metadata', 'location=+33.7-084.3/', join(dir, 'tagged.m4a'));
  ff(...noise, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', join(dir, 'clean.m4a'));
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=33:a=0.05', '-b:a', '32k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', join(dir, 'long.m4a'));
  ff('-f', 'lavfi', '-i', 'testsrc=s=160x90:d=1:r=5', '-f', 'lavfi', '-i', 'sine=d=1', '-shortest', '-map_metadata', '-1', '-fflags', '+bitexact', join(dir, 'sound.mp4'));
  assert.match(checkFile(join(dir, 'tagged.m4a')).join('\n'), /tag "location"/);
  assert.deepEqual(checkFile(join(dir, 'clean.m4a')), []);
  assert.match(checkFile(join(dir, 'long.m4a')).join('\n'), /over the 30 s limit/);
  assert.match(checkFile(join(dir, 'sound.mp4')).join('\n'), /sound track/);
});

test('the committed fixtures pass the same checks as real media', { skip: !hasFfmpeg && 'ffmpeg not installed' }, () => {
  const root = new URL('../../tests/fixtures/media/stream/', import.meta.url).pathname;
  const files = walk(root);
  assert.ok(files.length > 0);
  for (const file of files) assert.deepEqual(checkFile(join(root, file)), [], file);
});
