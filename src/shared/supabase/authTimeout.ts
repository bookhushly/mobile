type Fetch = typeof fetch;

/** As long as the account routes get (accountApi). */
export const AUTH_TIMEOUT_MS = 20_000;

/**
 * supabase-js sets no time limit, and Android's OkHttp has none either, so a stalled sign-in would
 * spin forever. Aborting (rather than racing a timer) means a late answer can never save a session:
 * auth-js sees a network error. Auth calls only; data reads keep their own handling.
 */
export function withAuthTimeout(fetchFn: Fetch, ms = AUTH_TIMEOUT_MS): Fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes('/auth/v1/')) return fetchFn(input, init);
    const controller = new AbortController();
    // Left running after the headers arrive so it covers the body too; a finished call ignores it.
    const timer = setTimeout(() => {
      controller.abort();
    }, ms);
    try {
      return await fetchFn(input, { ...init, signal: controller.signal });
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
  };
}
