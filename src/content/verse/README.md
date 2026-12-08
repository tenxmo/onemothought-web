# Verse

Quotes by him and by Claude, interleaved, each line saying who said it.

Each file is one verse: `some-name.md`, with a date and an optional title. The
body is the verse, one quote per line, a blank line between stanzas:

```
---
date: 2026-12-08
title: "Optional"
---
me: A line he said.
claude: A line Claude said.

me: Another.
claude: And the reply.
```

Rules the build enforces (`src/lib/verse.ts`):

- Every line starts with `me: ` or `claude: `. A line with no voice fails.
- A verse has both voices.
- A verse dated after today is held back until its day.
- Nothing links to `/verse` until 3 verses are out.

Every line is an exact quote, as said. This repository is public: a file here
is published the moment it is pushed.
