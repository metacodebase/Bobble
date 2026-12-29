/** Derive unique keys for read-only records that have no persistent ID. */
export function withContentKeys<T>(items: readonly T[], identity: (item: T) => unknown) {
  const counts = new Map<string, number>();
  return items.map((item) => {
    const content = JSON.stringify(identity(item));
    const occurrence = counts.get(content) ?? 0;
    counts.set(content, occurrence + 1);
    return { item, key: `${content}:${occurrence}` };
  });
}
