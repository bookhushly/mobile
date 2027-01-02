import { syncOutbox } from '@/features/gate/offline/batchSync';
import { gateDb } from '@/features/gate/offline/gateDb';
import { sendWaiting } from '@/features/gate/offline/sendWaiting';

jest.mock('@/features/gate/offline/gateDb', () => ({
  gateDb: jest.fn(),
  hasGateDb: () => Promise.resolve(true),
}));
jest.mock('@/features/gate/offline/batchSync', () => ({ syncOutbox: jest.fn() }));
jest.mock('@/features/gate/api/batch', () => ({ postBatch: jest.fn() }));
jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/shared/monitoring', () => ({ captureException: jest.fn() }));

const sync = jest.mocked(syncOutbox);
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  sync.mockReset().mockResolvedValue('idle');
  jest.mocked(gateDb).mockResolvedValue({
    outbox: {
      eventsWithUnsynced: () => Promise.resolve(['e1', 'e2']),
      retryNow: jest.fn(() => Promise.resolve()),
    },
  } as unknown as Awaited<ReturnType<typeof gateDb>>);
});

it('"Sync now" waits for a send already under way, then goes itself', async () => {
  let finish: (v: 'idle') => void = () => undefined;
  sync.mockReturnValueOnce(
    new Promise((r) => {
      finish = r;
    }),
  );
  const first = sendWaiting('u1', false);
  const second = sendWaiting('u1', true);
  await flush();
  expect(sync).toHaveBeenCalledTimes(1);
  finish('idle');
  await Promise.all([first, second]);
  expect(sync).toHaveBeenCalledTimes(4);
});

it('a failed run does not stop the next one', async () => {
  sync.mockRejectedValueOnce(new Error('disk'));
  await expect(sendWaiting('u1', false)).rejects.toThrow('disk');
  await sendWaiting('u1', true);
  expect(sync).toHaveBeenCalledTimes(3);
});

it('goes no further once the person has left', async () => {
  let live = true;
  sync.mockImplementationOnce(() => {
    live = false;
    return Promise.resolve('idle');
  });
  await sendWaiting('u1', false, () => live);
  expect(sync).toHaveBeenCalledTimes(1);
});
