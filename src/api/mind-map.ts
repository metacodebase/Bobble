import { API } from '@/src/api/endpoints';
import type { MindMapCluster } from '@/src/features/mind-map/types';
import { api, unwrap } from '@/src/services/api';
import { shouldUseOfflineData } from '@/src/services/offline/mode';

export async function listMindMapClusters(): Promise<MindMapCluster[]> {
  if (shouldUseOfflineData()) return [];
  const res = await api.get<MindMapCluster[]>(API.mindMap.root);
  return unwrap(res);
}

export interface AskMapAnswer {
  status: 'answered' | 'insufficient' | 'indexing';
  answer: string;
  sources: { id: string; title: string }[];
  mode: 'local-mock' | 'fixture' | 'openai';
}

export async function askMap(question: string, previousQuestions: string[] = []): Promise<AskMapAnswer> {
  return unwrap(await api.post<AskMapAnswer>('/api/mind-map/ask', { question, previousQuestions }));
}
