// Portfolio entries: newest first; the homepage shows the featured ones.

export interface WorkLike {
  id: string;
  body?: string;
  data: { date: string; featured: boolean; draft: boolean };
}

export function shown<T extends WorkLike>(entries: T[]): T[] {
  return entries
    .filter((e) => !e.data.draft)
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id));
}

export function featured<T extends WorkLike>(entries: T[]): T[] {
  return shown(entries).filter((e) => e.data.featured);
}

/** An entry gets its own page only when it has a write-up. */
export function hasWriteUp(entry: WorkLike): boolean {
  return (entry.body ?? '').trim().length > 0;
}

/** The homepage links to /work only when it holds more than the homepage already shows. */
export function hasMore(entries: WorkLike[]): boolean {
  const all = shown(entries);
  return all.some((e) => !e.data.featured || hasWriteUp(e));
}
