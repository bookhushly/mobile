import { act, renderHook } from '@testing-library/react-native';

import { itemLoad, useLoad } from '@/features/vendor/hooks/useVendorScreen';
import { VendorError } from '@/features/vendor/hooks/useVendorRequests';

jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => 0 } }));

const refetch = jest.fn(() => Promise.resolve());
const q = (over: object) => ({
  isError: false,
  fetchStatus: 'idle' as const,
  error: null as unknown,
  data: undefined as string | undefined,
  refetch,
  ...over,
});
const lost = { isError: true, error: new VendorError({ kind: 'network' }) };
const gone = { isError: true, error: new VendorError({ kind: 'notFound' }) };

describe('itemLoad', () => {
  it('a failed refresh keeps the job on screen', () => {
    expect(itemLoad(q({ ...lost, data: 'job' }))).toEqual({ status: 'ready', data: 'job' });
  });
  it('gone on the server replaces it', () => {
    expect(itemLoad(q({ ...gone, data: 'job' }))).toMatchObject({
      status: 'error',
      notFound: true,
    });
  });
  it('nothing loaded: an error with Retry when it failed or the phone is offline', () => {
    expect(itemLoad(q(lost))).toMatchObject({ status: 'error', notFound: false });
    expect(itemLoad(q({ fetchStatus: 'paused' }))).toMatchObject({ status: 'error' });
    expect(itemLoad(q({ fetchStatus: 'fetching' }))).toEqual({ status: 'loading' });
  });
});

it('useLoad: a failed refresh keeps the list; offline with nothing is an error', async () => {
  const { result, rerender } = await renderHook((p: ReturnType<typeof q>) => useLoad(p), {
    initialProps: q({ ...lost, data: 'jobs' }),
  });
  expect(result.current).toMatchObject({ status: 'ready', data: 'jobs' });
  await act(async () => {
    await rerender(q({ fetchStatus: 'paused' }));
  });
  expect(result.current.status).toBe('error');
});
