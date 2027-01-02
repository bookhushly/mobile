import { MutationObserver, onlineManager, QueryObserver } from '@tanstack/react-query';

import { queryClient } from '@/shared/api/queryClient';

// The app's own client, not a test one: these are its defaults with no signal.
beforeEach(() => {
  onlineManager.setOnline(false);
});
afterEach(() => {
  queryClient.clear();
  onlineManager.setOnline(true);
});

const lost = () => Promise.reject(Object.assign(new Error('lost'), { kind: 'network' }));

it('a save with no signal fails now; it is never held and sent later', async () => {
  const send = jest.fn(lost);
  const m = new MutationObserver(queryClient, { mutationFn: send });
  await expect(m.mutate()).rejects.toThrow('lost');
  onlineManager.setOnline(true);
  await queryClient.resumePausedMutations();
  expect(send).toHaveBeenCalledTimes(1);
});

it('a read with no signal is `paused` at once: saved tickets and gate lists show on that', () => {
  const fn = jest.fn(lost);
  const o = new QueryObserver(queryClient, { queryKey: ['a'], queryFn: fn });
  const off = o.subscribe(() => undefined);
  expect(o.getCurrentResult().fetchStatus).toBe('paused');
  expect(fn).not.toHaveBeenCalled();
  off();
});
