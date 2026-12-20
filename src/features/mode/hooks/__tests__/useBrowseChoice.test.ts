import { useBrowseChoice } from '@/features/mode/hooks/useBrowseChoice';
import type { memoryKv } from '@/shared/lib/kv';

jest.mock('@/shared/platform/storage', () => {
  const { memoryKv: make } =
    jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv');
  return { plainKv: make() };
});
const mockKv = jest.requireMock<{ plainKv: ReturnType<typeof memoryKv> }>(
  '@/shared/platform/storage',
).plainKv;

const store = () => useBrowseChoice.getState();

beforeEach(async () => {
  jest.restoreAllMocks();
  await mockKv.delete('bh.browse');
  useBrowseChoice.setState({ browsing: null, clearing: false });
});

it('is unknown until the stored choice has been read', () => {
  expect(store().browsing).toBeNull();
});

it('load reads a stored choice', async () => {
  await mockKv.set('bh.browse', '1');
  await store().load();
  expect(store().browsing).toBe(true);
});

it('load gives false when nothing is stored', async () => {
  await store().load();
  expect(store().browsing).toBe(false);
});

it('load gives false when the read fails, so Welcome still shows', async () => {
  jest.spyOn(mockKv, 'get').mockRejectedValue(new Error('disk'));
  await store().load();
  expect(store().browsing).toBe(false);
});

it('choose sets true and stores it', () => {
  store().choose();
  expect(store().browsing).toBe(true);
  expect(mockKv.dump()).toEqual({ 'bh.browse': '1' });
});

it('clear sets false and deletes the key', async () => {
  await mockKv.set('bh.browse', '1');
  await store().clear();
  expect(store().browsing).toBe(false);
  expect(mockKv.dump()).toEqual({});
});

it('a failed write or delete is not an unhandled rejection', async () => {
  jest.spyOn(mockKv, 'set').mockRejectedValue(new Error('disk'));
  jest.spyOn(mockKv, 'delete').mockRejectedValue(new Error('disk'));
  store().choose();
  expect(store().browsing).toBe(true);
  await store().clear();
  expect(store().browsing).toBe(false);
});

it('a slow read never undoes a clear made while it was running', async () => {
  await mockKv.set('bh.browse', '1');
  const loading = store().load();
  const clearing = store().clear();
  await loading;
  await clearing;
  expect(store().browsing).toBe(false);
});

it('clear flips the state only after the stored choice is gone, so a kill mid-clear cannot bring browsing back', async () => {
  await mockKv.set('bh.browse', '1');
  store().choose();
  let finish: () => void = () => undefined;
  jest.spyOn(mockKv, 'delete').mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const clearing = store().clear();
  // The delete has not resolved: browse mode is still on.
  expect(store().browsing).toBe(true);
  finish();
  await clearing;
  expect(store().browsing).toBe(false);
});

it('a cold start after clear reads off', async () => {
  store().choose();
  await store().clear();
  useBrowseChoice.setState({ browsing: null });
  await store().load();
  expect(store().browsing).toBe(false);
});

it('clear still turns browsing off when the delete fails, writing an explicit off', async () => {
  store().choose();
  jest.spyOn(mockKv, 'delete').mockRejectedValue(new Error('disk'));
  await store().clear();
  expect(store().browsing).toBe(false);
  expect(mockKv.dump()).toEqual({ 'bh.browse': '0' });
});

it('choosing browse again while a clear is in flight wins, in memory and on disk', async () => {
  store().choose();
  let finish: () => void = () => undefined;
  const realDelete = mockKv.delete.bind(mockKv);
  jest.spyOn(mockKv, 'delete').mockImplementation(
    (k: string) =>
      new Promise<void>((resolve) => {
        // The delete lands after choose's write, as a slow disk can make it.
        finish = () => void realDelete(k).then(resolve);
      }),
  );
  const clearing = store().clear();
  store().choose();
  expect(store().browsing).toBe(true);
  expect(store().clearing).toBe(false);
  finish();
  await clearing;
  expect(store().browsing).toBe(true);
  expect(mockKv.dump()).toEqual({ 'bh.browse': '1' });
});
