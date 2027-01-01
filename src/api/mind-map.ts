import { API } from '@/src/api/endpoints';
import type { MindMapCluster, ThemeMapOverrides } from '@/src/features/mind-map/types';
import { api, unwrap } from '@/src/services/api';
import { shouldUseOfflineData } from '@/src/services/offline/mode';

export async function listMindMapClusters(): Promise<MindMapCluster[]> {
  if (shouldUseOfflineData()) return [];
  const res = await api.get<MindMapCluster[]>(API.mindMap.root);
  return unwrap(res);
}

export type SavedThemeOverrides = ThemeMapOverrides & { revision: number };

export async function getThemeOverrides(
  accountId: string,
  signal: AbortSignal
): Promise<SavedThemeOverrides> {
  return unwrap(
    await api.get<SavedThemeOverrides>('/api/mind-map/customization', { accountId, signal })
  );
}

export async function putThemeOverrides(
  value: SavedThemeOverrides,
  accountId: string,
  signal: AbortSignal
): Promise<SavedThemeOverrides> {
  return unwrap(
    await api.put<SavedThemeOverrides>('/api/mind-map/customization', value, { accountId, signal })
  );
}

export interface AskMapAnswer {
  status: 'answered' | 'insufficient' | 'indexing';
  answer: string;
  sources: { id: string; title: string }[];
  mode: 'local-mock' | 'fixture' | 'openai';
}

export async function askMap(
  question: string,
  previousQuestions: string[] = []
): Promise<AskMapAnswer> {
  return unwrap(await api.post<AskMapAnswer>('/api/mind-map/ask', { question, previousQuestions }));
}
