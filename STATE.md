# STATE: onemothought-web

Last updated: 2026-12-11T23:16:00-05:00 (minimo/code/e93a2d9e)

This repository is public. Nothing private goes in this file.

## Goal
- onemothought.com as the one public home: a portfolio that is a record of proof; a stream of statements, one a day, in the order they were made; and verse, lines by him and by Claude interleaved. Every piece says who wrote it.

## Done
- 2026-12-08: `/stream` (days, weeks, months, themes, one page per day) and `/work` (cards from a content collection, optional write-up pages) built on branch `stream`. Both stay invisible in production until they have content: with no statements the build makes no `/stream` routes; `/work` appears only when it holds more than the homepage shows. Homepage output is unchanged (built HTML compared before and after). 14 unit tests; rules in [docs/stream-and-work.md](docs/stream-and-work.md).

- 2026-12-08: **media on statements** (branch `stream`): a statement can carry audio (his voice, or the room), an image, or a short silent video, plus the part of day it was said. `scripts/stream-media.mjs` prepares a file (cut, re-encode, all metadata removed, room sound refused if the local transcriber hears words) into a staging folder outside the repository; `npm run check:media` and the build enforce the rules. Checked with synthetic media only: a tagged recording, a photo with EXIF and a clip with talking were each refused. 30 unit tests.

- 2026-12-08: **who wrote it, and verse** (branch `stream`): logs and work entries require `by: me | claude | unclear` and show it (`unclear` shows nothing); the three existing entries are `unclear` because the record does not settle who wrote them. `/verse` renders verses of `me:` and `claude:` lines, with the stream's gates (no routes when empty, homepage link from 3). Homepage output still unchanged. 37 unit tests.

- 2026-12-08: **public-text gate and approval import** (branch `stream`): `npm run build` now fails if any public file holds an email, phone, IP, private hostname, home path, street address, or a term from the owner's private list (kept outside the repo, never printed). `npm run stream:import -- <note>` turns ticked lines of a review note into stream files, refusing the whole batch on any leak or clash. Dry run with all 23 seed quotes ticked: all pass. 49 unit tests.

- 2026-12-08: **verse candidates from a conversation** (branch `stream`): `npm run verse:candidates -- <transcript.jsonl> --out <note>` writes his typed lines and Claude's prose, in order, as a ready-to-cut verse; pasted text, tool output and hook text never get the `me:` label; leaking lines are dropped whole. Refuses real transcripts under an agent (checked on this session). The gate also found the privacy page names a machine (the OAuth client's name), already live; allowed for that one file by a private exemption until the client is renamed. 57 unit tests.

## In progress
- Stream, verse and work pages, awaiting content and review (branch: `stream`)
- `/consulting` route, blocked on its outstanding copy; see `NOTES.md` on that branch (branch: `consulting`)

## Next steps
- [ ] Review the stream and work pages on the `stream` branch preview
- [ ] Approve the first statements (tick them in the review note), then `npm run stream:import -- <note>`
- [ ] First real statement with media: record or photograph the moment, run `scripts/stream-media.mjs`, look and listen, then copy in
- [ ] Run `npm test` and `npm run check:media` in CI (needs ffmpeg on the runner)
- [ ] Add family names and other private words to the private terms file before the first push of real content
- [ ] Set `by:` on the three existing entries (the first log post, the two homepage cards), currently `unclear`
- [ ] A first verse: run `npm run verse:candidates` on a conversation (outside Claude Code), cut it, add it to `src/content/verse/`
- [ ] Decide whether to rename the Google OAuth client named on `/privacy` (it names a machine); then drop the exemption
- [ ] Choose the first work entries and their proof lines
- [ ] Merge `stream` to `main` (deploys to production)
- [ ] A daily rebuild so a future-dated statement appears on its day (Vercel deploy hook on a schedule)
- [ ] Fold docs/stream-and-work.md into `AGENTS.md` after `consulting` merges

- [ ] Samples before any publishing rules: the owner answered packet `GREV0Z` on 2026-12-08: "build capabilities that enable a diverse set of flows, need to see samples of what would be produced before agreeing to publish". Next: produce private samples of each flow (stream day with media, weekly view, a verse) for review; no publishing rules adopted

## Open questions
- Days view order: oldest first (the journey) or newest first (a feed)? Built oldest first with the latest on top.
- Header lines on `/stream`, `/verse` and `/work` are placeholder wording.
- Audio labels ("said aloud", "the room") are placeholder wording.
- Link previews assume a 1200x630 image; a day's own image may not be that shape.

- Tuning the selection (owner's question, omq `01M9M75X7G3MC4W2RW70X1YDYT`, 2026-12-11): proposed axes time scale, voice mix (me to claude), disclosure (principle to mechanism); loss = his approve/drop decisions on candidates; needs a few dozen decisions before a fit means anything. Audience signals would need a change to the privacy page's no-analytics promise: his call.

## Decisions
- Rules and their reasons: [docs/stream-and-work.md](docs/stream-and-work.md)
