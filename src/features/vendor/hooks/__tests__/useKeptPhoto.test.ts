import { act, renderHook } from '@testing-library/react-native';

import { useKeptPhoto } from '@/features/vendor/hooks/useKeptPhoto';
import { deleteLocalFile } from '@/shared/platform/deleteLocalFile';

jest.mock('@/shared/platform/deleteLocalFile', () => ({ deleteLocalFile: jest.fn() }));
const gone = jest.mocked(deleteLocalFile);
beforeEach(() => {
  gone.mockClear();
});

it('keeps a photo that was lost on the way, until it is sent', async () => {
  const h = await renderHook(() => useKeptPhoto());
  await act(() => {
    h.result.current.sending();
    h.result.current.settled('a.jpg', true);
  });
  expect(h.result.current.kept).toBe('a.jpg');
  expect(gone).not.toHaveBeenCalled();
  await act(() => {
    h.result.current.sending();
    h.result.current.settled('a.jpg', false);
  });
  expect(h.result.current.kept).toBeNull();
  expect(gone).toHaveBeenCalledWith('a.jpg');
});

it('closing the job removes a kept photo', async () => {
  const h = await renderHook(() => useKeptPhoto());
  await act(() => {
    h.result.current.settled('a.jpg', true);
  });
  await h.unmount();
  expect(gone).toHaveBeenCalledWith('a.jpg');
});

it('a send that ends after the job closed leaves no photo behind', async () => {
  const h = await renderHook(() => useKeptPhoto());
  const { sending, settled } = h.result.current;
  await act(() => {
    sending();
  });
  await h.unmount();
  expect(gone).not.toHaveBeenCalled();
  settled('a.jpg', true);
  expect(gone).toHaveBeenCalledTimes(1);
});
