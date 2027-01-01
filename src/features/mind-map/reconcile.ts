import type { ThemeMapOverrides } from './types';

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Replay only edited keys. Concurrent edits to the same key keep the server's
// accepted value, including when importing an older device's legacy snapshot.
export function reconcile(
  base: ThemeMapOverrides,
  local: ThemeMapOverrides,
  remote: ThemeMapOverrides,
  force = false
) {
  let changed = false;
  let conflict = false;
  function patch<T>(
    before: Record<string, T>,
    after: Record<string, T>,
    current: Record<string, T>
  ) {
    const result = { ...current };
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (equal(before[k], after[k]) || equal(current[k], after[k])) continue;
      if (!force && !equal(current[k], before[k])) {
        conflict = true;
        continue;
      }
      changed = true;
      if (Object.hasOwn(after, k)) result[k] = after[k];
      else delete result[k];
    }
    return result;
  }
  const themes = (o: ThemeMapOverrides) =>
    Object.fromEntries(o.customThemes.map((t) => [t.id, t.title]));
  const merges = patch(base.merges, local.merges, remote.merges);
  for (const start of Object.keys(merges)) {
    const path = new Set<string>();
    let id = start;
    while (Object.hasOwn(merges, id)) {
      if (path.has(id)) {
        // Reject only the cyclic edges. Preserve unrelated offline edits.
        conflict = true;
        for (const member of path) {
          if (Object.hasOwn(remote.merges, member)) merges[member] = remote.merges[member];
          else delete merges[member];
        }
        break;
      }
      path.add(id);
      id = merges[id];
    }
  }
  changed = !equal(merges, remote.merges);
  const value = {
    merges,
    names: patch(base.names, local.names, remote.names),
    positions: patch(base.positions ?? {}, local.positions ?? {}, remote.positions ?? {}),
    itemThemes: patch(base.itemThemes, local.itemThemes, remote.itemThemes),
    customThemes: Object.entries(patch(themes(base), themes(local), themes(remote))).map(
      ([id, title]) => ({ id, title })
    ),
  };
  return { value, changed, conflict };
}
