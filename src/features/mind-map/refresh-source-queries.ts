import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/src/services/query-keys';

export async function refreshBrainMapSources(queryClient: QueryClient) {
  await Promise.all([
    queryClient.refetchQueries({ queryKey: [...queryKeys.mindMap.all, 'overrides'], type: 'active' }),
    queryClient.refetchQueries({ queryKey: [...queryKeys.bobbles.all, 'all-pages'], exact: true, type: 'active' }),
    queryClient.refetchQueries({ queryKey: queryKeys.tasks.list('all'), exact: true, type: 'active' }),
  ]);
}
