import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MEDIA, mediaFor, previewImage, reconcile, type RawMedia } from './media.ts';

const room: RawMedia = { kind: 'audio', src: 'room.m4a', role: 'room' };
const photo: RawMedia = { kind: 'image', src: 'desk.jpg', alt: 'A desk at night' };

test('each item gets a URL under its own day', () => {
  const out = mediaFor('2026-12-07', [room, photo]);
  assert.deepEqual(out.map((m) => m.url), ['/media/stream/2026-12-07/room.m4a', '/media/stream/2026-12-07/desk.jpg']);
});

test('no media is fine', () => {
  assert.deepEqual(mediaFor('2026-12-07'), []);
});

test('a filename cannot reach outside its day', () => {
  for (const src of ['../x.jpg', 'a/b.jpg', '/etc/x.jpg', 'Desk.JPG', '.hidden.jpg', '']) {
    assert.throws(() => mediaFor('2026-12-07', [{ ...photo, src }]), /plain lowercase filename/, src);
  }
});

test('the extension must match the kind', () => {
  assert.throws(() => mediaFor('2026-12-07', [{ ...photo, src: 'desk.m4a' }]), /not a image file/);
  assert.throws(() => mediaFor('2026-12-07', [{ ...room, src: 'room.wav' }]), /not a audio file/);
});

test('audio says whether it is his voice or the room; nothing else has a role', () => {
  assert.throws(() => mediaFor('2026-12-07', [{ kind: 'audio', src: 'a.m4a' }]), /needs a role/);
  assert.throws(() => mediaFor('2026-12-07', [{ ...photo, role: 'room' }]), /only audio has a role/);
});

test('images and video need alt text', () => {
  assert.throws(() => mediaFor('2026-12-07', [{ kind: 'image', src: 'a.jpg' }]), /alt text/);
  assert.throws(() => mediaFor('2026-12-07', [{ kind: 'video', src: 'a.mp4', alt: '  ' }]), /alt text/);
});

test('duplicates and too many items fail', () => {
  assert.throws(() => mediaFor('2026-12-07', [room, room]), /listed twice/);
  const many = Array.from({ length: MAX_MEDIA + 1 }, (_, i) => ({ ...photo, src: `p${i}.jpg` }));
  assert.throws(() => mediaFor('2026-12-07', many), /more than 4/);
});

test('reconcile flags missing files and files nobody names', () => {
  const named = [{ date: '2026-12-07', src: 'room.m4a' }, { date: '2026-12-07', src: 'desk.jpg' }];
  assert.deepEqual(reconcile(named, ['2026-12-07/room.m4a', '2026-12-07/desk.jpg']), []);
  assert.deepEqual(reconcile(named, ['2026-12-07/room.m4a', '2026-12-06/stray.jpg']), [
    'missing file: 2026-12-07/desk.jpg',
    'file no statement names: 2026-12-06/stray.jpg',
  ]);
});

test('the preview is the first image, if any', () => {
  assert.equal(previewImage(mediaFor('2026-12-07', [room, photo])), '/media/stream/2026-12-07/desk.jpg');
  assert.equal(previewImage(mediaFor('2026-12-07', [room])), undefined);
});
