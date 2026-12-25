import type { PostWithMedia } from '@/features/posts/post-queries';
import type { PostTag } from '@/types/database';

export const tagIcons = {
  walk: 'paw-outline',
  meal: 'restaurant-outline',
  sleep: 'moon-outline',
  play: 'tennisball-outline',
  grooming: 'cut-outline',
  vet: 'medkit-outline',
  birthday: 'gift-outline',
  travel: 'airplane-outline',
  other: 'pricetag-outline',
} as const;

export const journalMediaTypes = ['all', 'photos', 'videos'] as const;
export type JournalMediaType = (typeof journalMediaTypes)[number];
export type JournalFeedFilter = {
  media: JournalMediaType;
  search: string;
  tag?: PostTag | undefined;
};

export function journalFeedKey(filter?: JournalFeedFilter) {
  const search = filter?.search.trim() ?? '';
  const media = filter?.media ?? 'all';
  const tag = filter?.tag ?? null;
  return search || media !== 'all' || tag
    ? ([media, search, tag] as const)
    : null;
}

export function journalContentPattern(search: string) {
  return search.trim().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

export function journalSearchPredicate(search: string) {
  // Quote each PostgREST value separately so punctuation stays inside the search.
  const pattern = journalContentPattern(search).replace(/["\\]/gu, '\\$&');
  return (
    'content.imatch."' + pattern + '",location_name.imatch."' + pattern + '"'
  );
}

export function journalMediaSelect(select: string, media?: JournalMediaType) {
  const relation = media === 'photos' ? 'post_media' : 'post_videos';
  return !media || media === 'all'
    ? select
    : select.replace(`${relation}(*)`, `${relation}!inner(*)`);
}

export type JournalItem = {
  id: string;
  post: PostWithMedia;
  photoIndex?: number;
};

export function journalRows(posts: PostWithMedia[], mode: JournalMediaType) {
  const columns = mode === 'photos' ? 3 : mode === 'videos' ? 2 : 1;
  const rows: JournalItem[][] = [];
  const seen = new Set<string>();
  const append = (item: JournalItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    const last = rows.at(-1);
    if (!last || last.length === columns) rows.push([item]);
    else last.push(item);
  };
  for (const post of posts) {
    if (mode === 'photos') {
      post.post_media.forEach((photo, photoIndex) =>
        append({ id: photo.id, photoIndex, post }),
      );
    } else if (mode === 'videos') {
      if (post.post_videos) append({ id: post.post_videos.id, post });
    } else {
      append({ id: post.id, post });
    }
  }
  return rows;
}
