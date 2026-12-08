import { z, defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

// Who wrote it: every log and work entry must say (src/lib/provenance.ts).
const by = z.enum(['me', 'claude', 'unclear']);

// A day, written quoted or bare: YAML reads a bare 2026-12-08 as a date, so take both.
const day = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.date().transform((d) => d.toISOString().slice(0, 10))]);

const logsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/logs' }),
  schema: z.object({
    by,
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    tags: z.array(z.string()).optional(),
    draft: z.boolean().default(false),
  }),
});

// One file per day, named for the day, so two statements can never share a date.
// STREAM_FIXTURES=1 builds against synthetic entries for local checks; production never sets it.
const streamCollection = defineCollection({
  loader: glob({
    pattern: '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].md',
    base: process.env.STREAM_FIXTURES ? './tests/fixtures/stream' : './src/content/stream',
  }),
  schema: z.object({
    themes: z.array(z.string()).default([]),
    standsFor: z.array(z.enum(['week', 'month'])).default([]),
    when: z.enum(['morning', 'afternoon', 'evening', 'night']).optional(),
    media: z.array(z.object({
      kind: z.enum(['image', 'audio', 'video']),
      src: z.string(),
      role: z.enum(['voice', 'room']).optional(),
      alt: z.string().optional(),
      caption: z.string().optional(),
    })).default([]),
  }),
});

const workCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/work' }),
  schema: z.object({
    by,
    title: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}$/),
    summary: z.string(),
    tech: z.array(z.string()).default([]),
    proof: z.array(z.string()).default([]),
    quote: z.object({ text: z.string(), date: day }).optional(),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

// One file per verse. The body is the verse: `me: …` and `claude: …` lines (src/lib/verse.ts).
const verseCollection = defineCollection({
  loader: glob({
    pattern: ['*.md', '!README.md'],
    base: process.env.STREAM_FIXTURES ? './tests/fixtures/verse' : './src/content/verse',
  }),
  schema: z.object({
    date: day,
    title: z.string().optional(),
    note: z.string().optional(),
  }),
});

export const collections = {
  'logs': logsCollection,
  'stream': streamCollection,
  'work': workCollection,
  'verse': verseCollection,
};
