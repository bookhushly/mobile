/**
 * `p`, or `onTimeout()` once `ms` have passed without an answer. For calls with no timeout of their
 * own (supabase-js database reads have none), so a request that never answers can't pin a screen.
 * The late answer, if it ever comes, is ignored.
 */
export function withDeadline<T>(p: Promise<T>, ms: number, onTimeout: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      resolve(onTimeout());
    }, ms);
  });
  return Promise.race([p, late]).finally(() => {
    clearTimeout(timer);
  });
}
