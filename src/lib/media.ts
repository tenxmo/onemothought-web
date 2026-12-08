// Media on a statement: an image, a sound, a short video from the same moment.
// Pure functions only (no Astro imports) so `node --test` can run them.

export const MAX_MEDIA = 4;
export const WHEN = ['morning', 'afternoon', 'evening', 'night'] as const;
export type When = (typeof WHEN)[number];

export type MediaKind = 'image' | 'audio' | 'video';
// voice: him saying it. room: the sound around him at the time, never speech.
export type AudioRole = 'voice' | 'room';

export interface RawMedia {
  kind: MediaKind;
  src: string;
  role?: AudioRole;
  alt?: string;
  caption?: string;
}

export interface Media extends RawMedia {
  url: string;
}

const EXTENSIONS: Record<MediaKind, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp'],
  audio: ['m4a', 'mp3'],
  video: ['mp4'],
};
const FILENAME = /^[a-z0-9][a-z0-9._-]*$/;

export const MEDIA_ROOT = '/media/stream';

/** Validate one day's media and give each item its public URL. A bad item fails the build. */
export function mediaFor(date: string, raw: RawMedia[] = []): Media[] {
  if (raw.length > MAX_MEDIA) throw new Error(`stream: ${date} has more than ${MAX_MEDIA} media items`);
  const seen = new Set<string>();
  return raw.map((item) => {
    const where = `stream: ${date} media "${item.src}"`;
    if (!FILENAME.test(item.src)) throw new Error(`${where} must be a plain lowercase filename`);
    if (seen.has(item.src)) throw new Error(`${where} is listed twice`);
    seen.add(item.src);
    const ext = item.src.split('.').pop() ?? '';
    if (!EXTENSIONS[item.kind].includes(ext)) {
      throw new Error(`${where} is not a ${item.kind} file (${EXTENSIONS[item.kind].join(', ')})`);
    }
    if (item.kind === 'audio' && !item.role) throw new Error(`${where} needs a role: voice or room`);
    if (item.kind !== 'audio' && item.role) throw new Error(`${where}: only audio has a role`);
    if (item.kind !== 'audio' && !item.alt?.trim()) throw new Error(`${where} needs alt text saying what it shows`);
    return { ...item, url: `${MEDIA_ROOT}/${date}/${item.src}` };
  });
}

/**
 * Compare the media the statements name with the files that exist.
 * `files` are paths relative to the media root, e.g. "2026-12-07/room.m4a".
 * A named file that is missing breaks a page; a file nobody names is still
 * public the moment it is pushed, so both are errors.
 */
export function reconcile(named: { date: string; src: string }[], files: string[]): string[] {
  const want = new Set(named.map((m) => `${m.date}/${m.src}`));
  const have = new Set(files);
  const problems: string[] = [];
  for (const path of [...want].sort()) if (!have.has(path)) problems.push(`missing file: ${path}`);
  for (const path of [...have].sort()) if (!want.has(path)) problems.push(`file no statement names: ${path}`);
  return problems;
}

/** The first image of a day, for link previews. */
export function previewImage(media: Media[]): string | undefined {
  return media.find((m) => m.kind === 'image')?.url;
}
