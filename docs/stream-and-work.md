# The stream and the work pages

Durable rules for `/stream` and `/work`, with the reason for each. Fold these
into `AGENTS.md` once the `consulting` branch (which rewrites that file) merges.

## The stream

**One statement a day, one file a day.** `src/content/stream/2026-12-07.md`:
the filename is the date and the permalink, the body is the statement. Two
statements cannot share a day because two files cannot share a name.

**This repository is public, so a pushed file is a published statement.** The
future-date hold in `src/lib/stream.ts` only keeps a statement off the site; it
is readable on GitHub from the push. Only statements already approved for the
public are committed. Candidates and drafts live outside the repository.

**Statements are quoted, never rewritten.** The stream is a record of what was
said and when. Trimming is allowed; rewording is not.

**No page until there is something to say.** With no statements out, the build
generates no `/stream` routes at all. The homepage nav links to `/stream` only
from `STREAM_THRESHOLD` (7) statements, the same reasoning as the writing-link
gate: a link must not resolve to a thin page.

**Zoom levels read the same statements.** Days shows every statement by month,
oldest first, with the latest on top. Weeks and Months show one statement per
stretch: the one marked `standsFor`, else the last one made. Themes show each
theme's statements in date order. No level adds text of its own.

**The build always starts clean (`astro build --force`).** Astro's content
cache keeps entries whose files are gone when a collection becomes empty.
Without `--force`, deleting the last statement would leave it on the site.

## Media on a statement

A statement can carry the sound, image or video of its moment:

```yaml
---
when: night                 # morning | afternoon | evening | night
media:
  - kind: audio
    src: room.m4a
    role: room              # room: the sound around him. voice: him saying it.
  - kind: image
    src: desk.jpg
    alt: "What the image shows"
---
```

Files live in `public/media/stream/<date>/` and are made with
`scripts/stream-media.mjs`, never copied in raw.

**No file arrives with metadata.** A phone recording or photo carries where it
was made, on what, and when. The tool re-encodes everything with all metadata
removed, and `npm run check:media` (and `npm test`) fail on any file that still
has a tag, an EXIF, XMP or IPTC block, or a text chunk.

**Room sound holds no speech.** The tool transcribes each room clip on the
local machine and refuses it if any words come back. If the transcriber cannot
be reached, the clip is refused: errors fall toward not publishing. The
`--i-listened` override is for a person who has listened to the clip; it is
ignored when the tool runs under an agent.

**Video carries no sound track.** Sound goes through the audio path, where it
is checked. A video with audio fails the check.

**The time of day is a part of the day, never a clock time.** `when: night`,
not `23:53`. A stream of exact times is a record of when someone is home and
awake.

**Statements and files must match.** The build fails when a statement names a
file that is missing, or when a media file exists that no statement names: an
unnamed file is still public from the push.

**Limits.** At most 4 items a day. Audio and video up to 30 s; audio 1 MB,
images 600 KB, video 8 MB (`scripts/lib/media-check.mjs`).

**The tool stages outside the repository** (`~/stream-staging`, or
`STREAM_STAGING`), so nothing is published by preparing it. Publishing is the
copy into `public/media/stream/<date>/` and the push.

## Work

**The homepage's Active Deployments render from `src/content/work/`.** Entries
with `featured: true` show on the homepage; the markup is the card that was
there before, so moving the two original cards changed no output.

**`/work` exists only when it adds something.** It is generated, and linked
from the homepage, only when there is a non-featured entry or an entry with a
write-up (`src/lib/work.ts`). A card with a body gets a page at `/work/<id>`.

**Proof lines are recorded numbers.** `proof:` holds figures that exist in a
project's own records (tests, dates, counts), never estimates.

## Checks

```sh
npm test                 # unit tests: src/lib and the media checker
npm run check:media      # every file under public/media/stream
npm run build            # production build
npm run build:fixtures   # same build against synthetic statements in tests/fixtures/stream
```
