import type { ActivityPage } from '@/features/customer/schemas/balance';

/**
 * The transactions read so far, newest first. Only the first page is read again, so a long list
 * costs one request and not one per page. `top`: how many came with that last read.
 */
export type Listed = ActivityPage & { top: number };

/** What was there, with the newest page read again on top of it. */
export function withNewest(before: Listed | undefined, newest: ActivityPage): Listed {
  const top = newest.data.length;
  const fresh = { ...newest, top };
  if (before === undefined || newest.next === null) return fresh;
  // An entry can move: money that comes in late jumps to the top. So the two are joined where the
  // newest page ends, by time. If that place isn't known, something could be missing between them,
  // and the list starts again.
  const last = newest.data.at(-1);
  const end = before.data.findIndex((e) => e.id === last?.id && e.created_at === last.created_at);
  const ids = new Set(newest.data.map((e) => e.id));
  const older = end === -1 ? [] : before.data.slice(end + 1).filter((e) => !ids.has(e.id));
  if (older.length === 0) return fresh;
  return { data: [...newest.data, ...older], next: before.next, top };
}

/** The page asked for with `after`, added at the end, unless the list has changed since. */
export function withOlder(before: Listed, after: string, page: ActivityPage): Listed {
  if (before.next !== after) return before;
  const ids = new Set(before.data.map((e) => e.id));
  return {
    data: [...before.data, ...page.data.filter((e) => !ids.has(e.id))],
    next: page.next,
    top: before.top,
  };
}
