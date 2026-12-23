import { withAuthTimeout } from '../authTimeout';

const AUTH = 'https://x.supabase.co/auth/v1/token?grant_type=password';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('aborts an auth call that never answers', async () => {
  const stalled = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new Error('aborted'));
        });
      }),
  );
  const call = expect(withAuthTimeout(stalled, 1000)(AUTH)).rejects.toThrow('aborted');
  await jest.advanceTimersByTimeAsync(1000);
  await call;
});

it('passes an answer through, with the request intact', async () => {
  const answer = {} as Response;
  const f = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>(() =>
    Promise.resolve(answer),
  );
  expect(await withAuthTimeout(f)(AUTH, { method: 'POST', body: 'b' })).toBe(answer);
  expect(f.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: 'b' });
});

it('leaves data reads alone', async () => {
  const f = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>(() =>
    Promise.resolve({} as Response),
  );
  const init = { method: 'GET' };
  await withAuthTimeout(f)('https://x.supabase.co/rest/v1/users', init);
  expect(f.mock.calls[0]?.[1]).toBe(init);
});
