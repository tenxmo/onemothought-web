# The stream, verse and work pages

Durable rules for `/stream`, `/verse` and `/work`, with the reason for each. Fold these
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

## What never goes public

**Every public file passes a text check before the site builds.**
`scripts/check-public-text.mjs` runs first in `npm run build` (so Vercel runs
it too) over `src/content`, `src/pages` and `src/components`. It fails on an
email address, phone number, IP address, tailnet or local hostname, home path,
or street address.

**The owner's private terms live outside the repository.** Names, machines,
employers and places go in `~/.config/onemothought/private-terms.txt` (or
`PUBLIC_TERMS_FILE`), one per line, matched as whole words in any case. A list
of private words in a public repository would itself be the leak. The checks
report a hit as "private term" and never print the word, so a log cannot leak
it either. Where the file is absent (CI, Vercel) only the generic patterns
run, so the local check is the one that matters before a push.

**A file may carry a hit on purpose only by name.** The privacy page gives a
contact address, so `src/pages/privacy.astro` may contain an email address
(`ALLOWED_KINDS` in the script). A private term is allowed in one file by a
`term @ path` line in the private terms file, so the exemption is as private
as the term. Nothing else is exempt.

## From approval to the stream

**Approval happens in the private review note; the import only carries it
out.** `npm run stream:import -- <note.md>` turns each ticked line into
`src/content/stream/<date>.md`. The recorded clock time becomes a part of the
day and the source pointer stays in the note. Any leak in any ticked line, two
ticks on one day, or a day that already holds a different statement stops the
whole import with nothing written (`--replace` for the last). `--dry-run`
shows the plan. Writing the files is not publishing; pushing is.

## From a conversation to verse

**Candidates come from the transcript, cutting comes from him.**
`npm run verse:candidates -- <transcript.jsonl> --out <vault note>` writes
every line he typed and every sentence Claude wrote, in order, labelled `me:`
or `claude:`, already in verse format. He deletes lines until a verse is left
and copies it to `src/content/verse/`.

**"me" means typed by him.** Hook output, system reminders, command echoes,
background-task notices, tool results, subagent text and anything pasted in
are not his and never get the label. Claude's thinking, tool calls, code,
tables and footers are left out of Claude's lines.

**It refuses to run on a real transcript under an agent,** as convarc refuses
to emit `by: me` under one: only he attributes his own words. The output must
be outside this repository, since it holds a whole conversation.

**Leaks are checked on whole lines before sentence splitting.** A split at
the dot in "example.com" would hide an address from a per-sentence check, so
a line that leaks is dropped whole, including its harmless sentences.

## Who wrote it

**Every log and work entry says who wrote it: `by: me`, `by: claude` or
`by: unclear`.** The field is required, so an unlabelled piece does not build.
The label is shown on `/logs` and `/work`. Text written by Claude in the first
person is still `by: claude`.

**`unclear` shows no label and makes no claim.** When the record cannot settle
who wrote something, it is not credited to him. The three entries that predate
the field are `unclear` for that reason; change one only on his word.

**The stream is `by: me` throughout,** which is why it takes only quotes. A
quote on a work card is labelled `by: me` with its date.

## Verse

**A verse interleaves lines by him and by Claude, each line saying whose it
is.** `src/content/verse/<name>.md`: a date, an optional title, and a body of
`me: …` and `claude: …` lines with blank lines between stanzas.

**Every line has a voice, and every line is a quote.** A line that does not
start with `me: ` or `claude: ` fails the build, and a verse needs both voices.
Lines are not reworded; the form works only if each label can be checked.

**Same gates as the stream.** No `/verse` routes until there is a verse; the
homepage links to it from `VERSE_THRESHOLD` (3); a future-dated verse is held
back but, being in a public repository, is readable from the push.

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
npm run check:public     # public text: patterns and private terms
npm run build            # production build
npm run build:fixtures   # same build against synthetic statements in tests/fixtures/stream
```
