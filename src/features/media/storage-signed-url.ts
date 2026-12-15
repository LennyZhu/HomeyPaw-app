import {
  type QueryClient,
  queryOptions,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { ImageSource } from 'expo-image';
import { useCallback, useMemo } from 'react';

import { requireSupabase } from '@/lib/supabase/client';

export const storageSignedUrlTtlSeconds = 60 * 60;
export const storageSignedUrlStaleTimeMs = 55 * 60_000;
export const storageSignedUrlGcTimeMs = 6 * 60 * 60_000;

export const storageSignedUrlKeys = {
  all: ['storage-signed-url'] as const,
  bucket: (bucket: string) => [...storageSignedUrlKeys.all, bucket] as const,
  path: (bucket: string, path: string) =>
    [...storageSignedUrlKeys.bucket(bucket), path] as const,
};

async function createStorageSignedUrl(bucket: string, path: string) {
  const { data, error } = await requireSupabase()
    .storage.from(bucket)
    .createSignedUrl(path, storageSignedUrlTtlSeconds);

  if (error || !data.signedUrl) {
    throw error ?? new Error('STORAGE_SIGNED_URL_UNAVAILABLE');
  }

  return data.signedUrl;
}

export function storageSignedUrlQueryOptions(bucket: string, path: string) {
  return queryOptions({
    gcTime: storageSignedUrlGcTimeMs,
    queryFn: () => createStorageSignedUrl(bucket, path),
    queryKey: storageSignedUrlKeys.path(bucket, path),
    refetchOnMount: true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: 1,
    staleTime: storageSignedUrlStaleTimeMs,
  });
}

export async function getStorageSignedUrls(
  queryClient: QueryClient,
  bucket: string,
  paths: string[],
) {
  const stablePaths = [...new Set(paths.filter(Boolean))].sort();
  const entries = await Promise.all(
    stablePaths.map(
      async (path) =>
        [
          path,
          await queryClient.fetchQuery(
            storageSignedUrlQueryOptions(bucket, path),
          ),
        ] as const,
    ),
  );
  return Object.fromEntries(entries) as Record<string, string>;
}

export function useStorageSignedUrl(bucket: string, path: string | null) {
  return useQuery({
    ...storageSignedUrlQueryOptions(bucket, path ?? ''),
    enabled: Boolean(path),
  });
}

// Only cache misses that start together share a request. Each path still
// owns its query, expiry, cancellation and failure state.
export function createBatchSigner(bucket: string) {
  type Entry = { path: string; signal: AbortSignal | undefined };
  let pending:
    { entries: Entry[]; result: Promise<Map<string, string>> } | undefined;
  return async (path: string, signal?: AbortSignal) => {
    if (!pending) {
      const entries: Entry[] = [];
      const result = Promise.resolve().then(async () => {
        if (pending?.entries === entries) pending = undefined;
        const paths = entries
          .filter((entry) => !entry.signal?.aborted)
          .map((entry) => entry.path);
        if (!paths.length) return new Map<string, string>();
        const { data, error } = await requireSupabase()
          .storage.from(bucket)
          .createSignedUrls(paths, storageSignedUrlTtlSeconds);
        if (error) throw error;
        const urls = new Map<string, string>();
        for (const item of data) {
          if (item.path && item.signedUrl && !item.error)
            urls.set(item.path, item.signedUrl);
        }
        return urls;
      });
      pending = { entries, result };
    }
    const batch = pending;
    batch.entries.push({ path, signal });
    if (batch.entries.length === 100) pending = undefined;
    const url = (await batch.result).get(path);
    if (!url || signal?.aborted)
      throw new Error('STORAGE_SIGNED_URL_UNAVAILABLE');
    return url;
  };
}

export function useStorageSignedUrls(
  bucket: string,
  paths: string[],
  { batch = false } = {},
) {
  const queryClient = useQueryClient();
  const sign = useMemo(
    () => (batch ? createBatchSigner(bucket) : null),
    [batch, bucket],
  );
  const pathKey = [...new Set(paths.filter(Boolean))].sort().join('\u0000');
  const stablePaths = useMemo(
    () => (pathKey ? pathKey.split('\u0000') : []),
    [pathKey],
  );
  const results = useQueries({
    queries: stablePaths.map((path) => ({
      ...storageSignedUrlQueryOptions(bucket, path),
      ...(sign ? { queryFn: () => sign(path) } : {}),
    })),
  });
  const data = useMemo(
    () =>
      Object.fromEntries(
        stablePaths.flatMap((path, index) => {
          const url = results[index]?.data;
          return url ? ([[path, url]] as const) : [];
        }),
      ) as Record<string, string>,
    [results, stablePaths],
  );
  const refetchPath = useCallback(
    async (path: string) => {
      await queryClient.invalidateQueries({
        exact: true,
        queryKey: storageSignedUrlKeys.path(bucket, path),
        refetchType: 'none',
      });
      return queryClient.fetchQuery(storageSignedUrlQueryOptions(bucket, path));
    },
    [bucket, queryClient],
  );

  return {
    data,
    isError: results.some((result) => result.isError),
    isPending:
      stablePaths.length > 0 && results.some((result) => result.isPending),
    refetchPath,
  };
}

export function createStorageImageCacheKey(bucket: string, path: string) {
  return `${bucket}:${path}`;
}

export function createStorageImageSource(
  bucket: string,
  path: string,
  uri: string | null | undefined,
): ImageSource | null {
  return uri
    ? { cacheKey: createStorageImageCacheKey(bucket, path), uri }
    : null;
}
