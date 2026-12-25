import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { useBackendCapability } from '@/features/family/backend-capability';
import type { BackendCapability } from '@/features/family/backend-capability-state';
import { petFamilyKeys } from '@/features/family/family-queries';
import { useStorageSignedUrls } from '@/features/media/storage-signed-url';
import {
  createJournalDateRangeKey,
  toJournalCreatedAtBounds,
  type JournalDateRange,
} from '@/features/journal/journal-browsing';
import {
  journalSearchPredicate,
  journalFeedKey,
  journalMediaSelect,
  type JournalFeedFilter,
} from '@/features/journal/journal-feed';
import { toDateOnly } from '@/features/pets/pet-dates';
import { requireSupabase } from '@/lib/supabase/client';
import type { Post, PostMedia, PostVideo } from '@/types/database';

import { postMediaBucket } from './post-media';
import { forgetInteractionPost } from './interactions/interaction-state';
import {
  publishPost,
  savePostEdit,
  type PublishProgress,
} from './post-publishing';
import type { PostFormValues } from './post-schema';
import type { PostMediaDraft } from './post-media';
import { getPostSelect } from './post-query-contract';
import {
  createPostVideoSignedUrl,
  createPostVideoThumbnailSignedUrls,
  type PostVideoDraft,
} from './video/post-video-storage';

export type PostWithMedia = Post & {
  post_media: PostMedia[];
  post_videos: PostVideo | null;
};
export type PetMemory = {
  kind: 'on_this_day' | 'recent';
  postId: string;
  yearsAgo: number | null;
};

type PostCursor = Pick<Post, 'created_at' | 'event_date' | 'id'>;
type PostPage = {
  nextCursor: PostCursor | null;
  posts: PostWithMedia[];
};

const postPageSize = 10;

export const postKeys = {
  all: (userId: string | undefined) => ['posts', userId] as const,
  detail: (userId: string | undefined, postId: string) =>
    ['posts', userId, 'detail', postId] as const,
  listRoot: (userId: string | undefined, petId: string | null) =>
    ['posts', userId, 'list', petId] as const,
  list: (
    userId: string | undefined,
    petId: string | null,
    dateRange?: JournalDateRange,
    filter?: JournalFeedFilter,
  ) => {
    const feedKey = journalFeedKey(filter);
    return [
      'posts',
      userId,
      'list',
      petId,
      createJournalDateRangeKey(dateRange),
      ...(feedKey ?? []),
    ] as const;
  },
  memory: (
    userId: string | undefined,
    petId: string | null,
    localToday: string,
  ) => ['posts', userId, 'memory', petId, localToday] as const,
  videoThumbnailUrls: (
    userId: string | undefined,
    petId: string | null,
    paths: string[],
  ) => ['posts', userId, 'video-thumbnail-urls', petId, ...paths] as const,
  videoUrl: (userId: string | undefined, petId: string | null, path: string) =>
    ['posts', userId, 'video-url', petId, path] as const,
};

type PostWithRelations = Post & {
  post_media: PostMedia[] | null;
  post_videos?: PostVideo | PostVideo[] | null;
};

function normalizePost(post: PostWithRelations): PostWithMedia {
  return {
    ...post,
    post_media: post.post_media ?? [],
    post_videos: Array.isArray(post.post_videos)
      ? (post.post_videos[0] ?? null)
      : (post.post_videos ?? null),
  };
}

async function fetchPetMemory(
  petId: string,
  localToday: string,
): Promise<PetMemory | null> {
  const { data, error } = await requireSupabase().rpc('get_pet_memory', {
    local_today: localToday,
    target_pet_id: petId,
  });

  if (error) {
    throw error;
  }

  const memory = data[0];
  return memory
    ? {
        kind: memory.memory_kind,
        postId: memory.memory_post_id,
        yearsAgo: memory.memory_years_ago,
      }
    : null;
}

async function fetchPostPage(
  petId: string,
  cursor: PostCursor | null,
  dateRange: JournalDateRange | undefined,
  capability: BackendCapability,
  filter?: JournalFeedFilter,
): Promise<PostPage> {
  if (capability === 'LEGACY_PET' && filter?.media === 'videos') {
    return { nextCursor: null, posts: [] };
  }
  let query = requireSupabase()
    .from('posts')
    .select(journalMediaSelect(getPostSelect(capability), filter?.media))
    .eq('pet_id', petId)
    .order('event_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .order('position', { ascending: true, referencedTable: 'post_media' })
    .limit(postPageSize + 1);

  if (filter?.search.trim())
    query = query.or(journalSearchPredicate(filter.search));
  if (filter?.tag) query = query.eq('tag', filter.tag);

  const createdAtBounds = toJournalCreatedAtBounds(dateRange);
  if (createdAtBounds) {
    query = query
      .gte('created_at', createdAtBounds.startUtc)
      .lt('created_at', createdAtBounds.endExclusiveUtc);
  }

  if (cursor) {
    query = query.or(
      `event_date.lt.${cursor.event_date},and(event_date.eq.${cursor.event_date},created_at.lt.${cursor.created_at}),and(event_date.eq.${cursor.event_date},created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  const hasNextPage = data.length > postPageSize;
  const posts = data
    .slice(0, postPageSize)
    .map((post) => normalizePost(post as unknown as PostWithRelations));
  const lastPost = posts.at(-1);

  return {
    nextCursor:
      hasNextPage && lastPost
        ? {
            created_at: lastPost.created_at,
            event_date: lastPost.event_date,
            id: lastPost.id,
          }
        : null,
    posts,
  };
}

async function fetchPost(postId: string, capability: BackendCapability) {
  const { data, error } = await requireSupabase()
    .from('posts')
    .select(getPostSelect(capability))
    .eq('id', postId)
    .order('position', { ascending: true, referencedTable: 'post_media' })
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? normalizePost(data as unknown as PostWithRelations) : null;
}

async function deletePost(postId: string) {
  const { data, error } = await requireSupabase().functions.invoke<{
    deleted: boolean;
  }>('delete-post', { body: { postId } });

  if (error || !data?.deleted) {
    throw error ?? new Error('POST_DELETE_FAILED');
  }

  return data;
}

export function usePosts(
  petId: string | null,
  dateRange?: JournalDateRange,
  filter?: JournalFeedFilter,
) {
  const { user } = useAuth();
  const capability = useBackendCapability();

  return useInfiniteQuery<
    PostPage,
    Error,
    InfiniteData<PostPage>,
    ReturnType<typeof postKeys.list>,
    PostCursor | null
  >({
    enabled: Boolean(user && petId && capability.data),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null as PostCursor | null,
    queryFn: ({ pageParam }) =>
      fetchPostPage(petId!, pageParam, dateRange, capability.data!, filter),
    queryKey: postKeys.list(user?.id, petId, dateRange, filter),
  });
}

export function usePetMemory(petId: string | null, today = new Date()) {
  const { user } = useAuth();
  const localToday = toDateOnly(today);

  return useQuery({
    enabled: Boolean(user && petId),
    queryFn: () => fetchPetMemory(petId!, localToday),
    queryKey: postKeys.memory(user?.id, petId, localToday),
  });
}

export function usePost(postId: string) {
  const { user } = useAuth();
  const capability = useBackendCapability();

  return useQuery({
    enabled: Boolean(user && postId && capability.data),
    queryFn: () => fetchPost(postId, capability.data!),
    queryKey: postKeys.detail(user?.id, postId),
  });
}

export function usePostMediaUrls(storagePaths: string[]) {
  return useStorageSignedUrls(postMediaBucket, storagePaths);
}

export function usePostVideoThumbnailUrls(
  storagePaths: string[],
  petId: string | null,
) {
  const { user } = useAuth();
  const stablePaths = [...new Set(storagePaths)].sort();

  return useQuery({
    enabled: Boolean(user && stablePaths.length > 0),
    gcTime: 3_600_000,
    queryFn: () => createPostVideoThumbnailSignedUrls(stablePaths),
    queryKey: postKeys.videoThumbnailUrls(user?.id, petId, stablePaths),
    staleTime: 3_000_000,
  });
}

export function usePostVideoUrl(
  storagePath: string | null,
  petId: string | null,
  enabled: boolean,
) {
  const { user } = useAuth();

  return useQuery({
    enabled: Boolean(user && enabled && storagePath),
    gcTime: 600_000,
    queryFn: () => createPostVideoSignedUrl(storagePath!),
    queryKey: postKeys.videoUrl(user?.id, petId, storagePath ?? ''),
    retry: 1,
    staleTime: 540_000,
  });
}

type CreatePostInput = {
  media: PostMediaDraft[];
  petId: string;
  signal?: AbortSignal;
  values: PostFormValues;
  video: PostVideoDraft | null;
  onProgress?: (progress: PublishProgress) => void;
};

export function useCreatePost() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePostInput) => {
      if (!user) {
        throw new Error('AUTHENTICATION_REQUIRED');
      }

      return publishPost({ ...input, userId: user.id });
    },
    onSuccess: (post) => {
      void queryClient.invalidateQueries({
        queryKey: postKeys.listRoot(user?.id, post.pet_id),
      });
      void queryClient.invalidateQueries({
        queryKey: petFamilyKeys.postAuthors(user?.id, post.pet_id),
      });
      void queryClient.invalidateQueries({
        queryKey: ['posts', user?.id, 'memory', post.pet_id],
      });
      queryClient.setQueryData(postKeys.detail(user?.id, post.id), undefined);
    },
  });
}

type UpdatePostInput = CreatePostInput & {
  originalMedia: PostMedia[];
  originalVideo: PostVideo | null;
  post: Post;
};

export function useUpdatePost() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdatePostInput) => {
      if (!user) {
        throw new Error('AUTHENTICATION_REQUIRED');
      }

      return savePostEdit({ ...input, userId: user.id });
    },
    onSuccess: ({ post }) => {
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: postKeys.listRoot(user?.id, post.pet_id),
        }),
        queryClient.invalidateQueries({
          queryKey: postKeys.detail(user?.id, post.id),
        }),
        queryClient.invalidateQueries({
          queryKey: ['posts', user?.id, 'memory', post.pet_id],
        }),
      ]);
    },
  });
}

export function useDeletePost() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deletePost,
    onSuccess: (_data, postId) => {
      if (user) forgetInteractionPost(queryClient, user.id, postId);
      const cachedPost = queryClient.getQueryData<PostWithMedia | null>(
        postKeys.detail(user?.id, postId),
      );
      queryClient.removeQueries({
        queryKey: postKeys.detail(user?.id, postId),
      });
      void queryClient.invalidateQueries({
        queryKey: postKeys.all(user?.id),
      });
      if (cachedPost) {
        void queryClient.invalidateQueries({
          queryKey: petFamilyKeys.postAuthors(user?.id, cachedPost.pet_id),
        });
      }
    },
  });
}
