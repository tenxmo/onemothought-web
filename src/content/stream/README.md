# The stream

One statement a day, in the order they were made.

Each file is one day, named for it: `2026-12-07.md`. The body is the statement,
as plain text. Frontmatter is optional:

```yaml
---
themes: [loop, attention]   # up to 3 lowercase slugs
standsFor: [week]           # this statement stands for its week and/or month
---
```

A statement can also carry the sound, image or video of its moment (`when:`
and `media:`); see `docs/stream-and-work.md`. Media files are made with
`scripts/stream-media.mjs`, which removes their metadata and checks room sound
for speech.

Rules the build enforces (`src/lib/stream.ts`):

- A file dated after today is held back until its day.
- A malformed file fails the build.
- Nothing links to `/stream` until 7 statements are out.

This repository is public. A file here is published the moment it is pushed,
whatever its date. Only statements already approved for the public go in.
