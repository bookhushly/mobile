import { onlineManager } from '@tanstack/react-query';

import { afterSave, untilOffline } from '@/shared/lib/untilOffline';

const never = () => new Promise<void>(() => undefined);

afterEach(() => {
  onlineManager.setOnline(true);
});

it('ends at once with no signal, though the read is held', async () => {
  onlineManager.setOnline(false);
  await expect(untilOffline(never())).resolves.toBeUndefined();
});

it('ends when the signal goes while it waits', async () => {
  const done = jest.fn();
  const wait = untilOffline(never()).then(done);
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  onlineManager.setOnline(false);
  await wait;
  expect(done).toHaveBeenCalledTimes(1);
});

it('otherwise ends with the work, failed or not', async () => {
  await expect(untilOffline(Promise.resolve(1))).resolves.toBeUndefined();
  await expect(untilOffline(Promise.reject(new Error('x')))).resolves.toBeUndefined();
});

it('a failed save never waits for the lists; a done one does, until the signal goes', async () => {
  expect(afterSave(new Error('lost'), never())).toBeUndefined();
  const done = jest.fn();
  const wait = afterSave(null, never())?.then(done);
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  onlineManager.setOnline(false);
  await wait;
  expect(done).toHaveBeenCalledTimes(1);
});
