// Who wrote a piece. Every log and work entry must say; the build refuses one that does not.
// `unclear` makes no claim either way and shows no label: when the record cannot
// settle it, the error falls toward not crediting him.

export const BY = ['me', 'claude', 'unclear'] as const;
export type By = (typeof BY)[number];

/** The label a reader sees, or nothing when authorship is unclear. */
export function byLabel(by: By): string | undefined {
  return by === 'unclear' ? undefined : `by: ${by}`;
}
