import AsyncStorage from '@react-native-async-storage/async-storage';
import { getThemeOverrides, putThemeOverrides, type SavedThemeOverrides } from '@/src/api/mind-map';
import { toast } from '@/src/utils/toast';
import { reconcile } from './reconcile';
import { loadThemeOverrides } from './theme-overrides';
import { EMPTY_THEME_OVERRIDES, type ThemeMapOverrides } from './types';

type Snapshot = { base: SavedThemeOverrides; local: ThemeMapOverrides };
const key = (id: string) => 'bobble.brain-map.sync.v1.' + id;
let tail = Promise.resolve();
function serialize<T>(work: () => Promise<T>) {
  const next = tail.then(work);
  tail = next.then(
    () => {},
    () => {}
  );
  return next;
}

async function read(id: string): Promise<Snapshot> {
  const raw = await AsyncStorage.getItem(key(id));
  // Keep the original overrides as a recovery copy. Only import once.
  return raw
    ? JSON.parse(raw)
    : {
        base: { ...EMPTY_THEME_OVERRIDES, revision: 0 },
        local: await loadThemeOverrides(id),
      };
}

export function enqueueEdit(id: string, before: ThemeMapOverrides, after: ThemeMapOverrides) {
  return serialize(async () => {
    const state = await read(id);
    const local = reconcile(before, after, state.local, true).value;
    await AsyncStorage.setItem(key(id), JSON.stringify({ ...state, local }));
    return local;
  });
}

// Serialize network writes per account, separately from the local storage lock.
// A drag can still be recorded while the previous request is in flight.
const flights = new Map<string, Promise<ThemeMapOverrides>>();
export function synchronize(id: string) {
  const previous = flights.get(id);
  const result = previous
    ? previous.then(
        () => runSync(id),
        () => runSync(id)
      )
    : runSync(id);
  flights.set(id, result);
  const clear = () => {
    if (flights.get(id) === result) flights.delete(id);
  };
  void result.then(clear, clear);
  return result;
}

async function runSync(id: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await getThemeOverrides(id, controller.signal);
      const snapshot = await serialize(() => read(id));
      if (remote.revision < snapshot.base.revision) continue;
      const delta = reconcile(snapshot.base, snapshot.local, remote);
      let saved = remote;
      if (delta.changed) {
        try {
          saved = await putThemeOverrides(
            { ...delta.value, revision: remote.revision },
            id,
            controller.signal
          );
        } catch (error) {
          if ((error as { status?: number }).status === 409) continue;
          throw error;
        }
      }
      return await serialize(async () => {
        const latest = await read(id);
        if (latest.base.revision > saved.revision) return latest.local;
        if (delta.conflict) {
          await AsyncStorage.setItem(key(id) + '.conflict', JSON.stringify(snapshot));
          toast.error('Another device changed the same theme. Its saved changes were kept.');
        }
        // Keep edits made while this request was in flight.
        const local = reconcile(snapshot.local, latest.local, saved, true).value;
        if (
          saved.revision !== latest.base.revision ||
          delta.conflict ||
          delta.changed ||
          !latest.base.positions ||
          JSON.stringify(latest.local) !== JSON.stringify(local)
        ) {
          await AsyncStorage.setItem(key(id), JSON.stringify({ base: saved, local }));
        }
        return local;
      });
    }
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status && status < 500 && status !== 429) throw error;
    if (!status && !(error instanceof TypeError) && (error as Error).name !== 'AbortError')
      throw error;
  } finally {
    clearTimeout(timeout);
  }
  return serialize(async () => (await read(id)).local);
}
