import { act, renderHook } from '@testing-library/react-native';

import { posterPixels, usePosterPhoto } from '@/features/customer/ui/usePosterPhoto';

const load = (width: number, height: number) =>
  ({ source: { width, height } }) as Parameters<ReturnType<typeof usePosterPhoto>['onLoad']>[0];
const URI = 'https://elsewhere.test/poster.jpg';

it('keeps the first shape, whatever later loads report', async () => {
  const onShape = jest.fn();
  const { result } = await renderHook(() => usePosterPhoto(URI, 800, onShape));
  await act(async () => {
    result.current.onLoad(load(800, 1000));
    await Promise.resolve();
  });
  await act(async () => {
    result.current.onLoad(load(799, 1000));
    await Promise.resolve();
  });
  expect(result.current.ratio).toBe(0.8);
  expect(onShape).toHaveBeenCalledTimes(1);
});

it('fails only once there is nothing left to try', async () => {
  const { result } = await renderHook(() => usePosterPhoto(URI, 800));
  const tries = result.current.source.uri === URI ? 1 : 2;
  for (let i = 0; i < tries; i += 1) {
    expect(result.current.failed).toBe(false);
    await act(async () => {
      result.current.onError();
      await Promise.resolve();
    });
  }
  expect(result.current.source.uri).toBe(URI);
  expect(result.current.failed).toBe(true);
});

it('asks for one size of poster, whatever way the phone is held, and never a huge one', () => {
  expect(posterPixels({ width: 390, height: 844 }, 3)).toBe(1080);
  expect(posterPixels({ width: 844, height: 390 }, 3)).toBe(1080);
  expect(posterPixels({ width: 360, height: 720 }, 2)).toBe(720);
});
