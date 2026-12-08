# STATE: onemothought-web

Last updated: 2026-12-08T00:02:00-05:00 (minimo/code/e93a2d9e)

This repository is public. Nothing private goes in this file.

## Goal
- onemothought.com as the one public home: a portfolio that is a record of proof, and a stream of statements, one a day, in the order they were made.

## Done
- 2026-12-08: `/stream` (days, weeks, months, themes, one page per day) and `/work` (cards from a content collection, optional write-up pages) built on branch `stream`. Both stay invisible in production until they have content: with no statements the build makes no `/stream` routes; `/work` appears only when it holds more than the homepage shows. Homepage output is unchanged (built HTML compared before and after). 14 unit tests; rules in [docs/stream-and-work.md](docs/stream-and-work.md).

## In progress
- Stream and work pages, awaiting content and review (branch: `stream`)
- `/consulting` route, blocked on its outstanding copy; see `NOTES.md` on that branch (branch: `consulting`)

## Next steps
- [ ] Review the stream and work pages on the `stream` branch preview
- [ ] Approve the first statements; add them to `src/content/stream/`
- [ ] Choose the first work entries and their proof lines
- [ ] Merge `stream` to `main` (deploys to production)
- [ ] A daily rebuild so a future-dated statement appears on its day (Vercel deploy hook on a schedule)
- [ ] Fold docs/stream-and-work.md into `AGENTS.md` after `consulting` merges

## Open questions
- Days view order: oldest first (the journey) or newest first (a feed)? Built oldest first with the latest on top.
- Header line on `/stream` and `/work` is placeholder wording.

## Decisions
- Rules and their reasons: [docs/stream-and-work.md](docs/stream-and-work.md)
