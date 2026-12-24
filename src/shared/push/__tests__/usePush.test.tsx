import { act, renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { useState } from 'react';

import { pushRegistration } from '@/shared/push/pushDevice';
import { usePush } from '@/shared/push/usePush';

jest.mock('@/shared/push/pushDevice', () => ({
  pushRegistration: { register: jest.fn(() => Promise.resolve('registered')) },
  setPushSignedIn: jest.fn(),
}));

const UUID = '11111111-2222-4333-8444-555555555555';
const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
const register = jest.mocked(pushRegistration.register);
const lastResponse = jest.mocked(Notifications.useLastNotificationResponse);

const tapped = (data: Record<string, unknown>, id = 'n1') =>
  ({
    actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
    notification: { request: { identifier: id, content: { data } } },
  }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  lastResponse.mockReturnValue(null);
});

it('registers while signed in, and again when the token changes', async () => {
  const { rerender } = await renderHook(
    (p: { signedIn: boolean }) => {
      usePush({ signedIn: p.signedIn, mode: 'customer', onOpen: jest.fn() });
    },
    { initialProps: { signedIn: false } },
  );
  expect(register).not.toHaveBeenCalled();
  await rerender({ signedIn: true });
  expect(register).toHaveBeenCalledTimes(1);
  const listener = jest.mocked(Notifications.addPushTokenListener).mock.calls[0]?.[0];
  listener?.({ type: 'ios', data: 'new' });
  expect(register).toHaveBeenCalledTimes(2);
});

it('ignores a token event that repeats the same token (fetching the token fires one)', async () => {
  await renderHook(() => {
    usePush({ signedIn: true, mode: 'customer', onOpen: jest.fn() });
  });
  expect(register).toHaveBeenCalledTimes(1);
  const listener = jest.mocked(Notifications.addPushTokenListener).mock.calls[0]?.[0];
  listener?.({ type: 'ios', data: 'device-1' });
  listener?.({ type: 'ios', data: 'device-1' });
  listener?.({ type: 'ios', data: 'device-1' });
  expect(register).toHaveBeenCalledTimes(2);
  listener?.({ type: 'ios', data: 'device-2' });
  expect(register).toHaveBeenCalledTimes(3);
});

it('opens a tapped push once the mode is known, and only once', async () => {
  lastResponse.mockReturnValue(tapped({ type: 'b', booking_type: 'event', booking_id: UUID }));
  const onOpen = jest.fn();
  const { rerender } = await renderHook(
    (p: { mode: string }) => {
      usePush({ signedIn: true, mode: p.mode, onOpen });
    },
    { initialProps: { mode: 'loading' } },
  );
  expect(onOpen).not.toHaveBeenCalled();
  await rerender({ mode: 'customer' });
  await tick();
  expect(onOpen).toHaveBeenCalledWith({ kind: 'booking', bookingKind: 'event', id: UUID });
  await rerender({ mode: 'customer' });
  await tick();
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(jest.mocked(Notifications.clearLastNotificationResponse).mock.calls).toHaveLength(1);
});

it('the silent claim push and staff modes open nothing', async () => {
  lastResponse.mockReturnValue(tapped({ type: 'push_token_claim', nonce: 'x' }));
  const onOpen = jest.fn();
  await renderHook(() => {
    usePush({ signedIn: true, mode: 'customer', onOpen });
  });
  expect(onOpen).not.toHaveBeenCalled();
});

it('a tap that lands in a staff mode is dropped, not opened later in customer mode', async () => {
  lastResponse.mockReturnValue(tapped({ type: 'b', booking_type: 'hotel', booking_id: UUID }));
  const onOpen = jest.fn();
  const { rerender } = await renderHook(
    (p: { mode: string }) => {
      usePush({ signedIn: true, mode: p.mode, onOpen });
    },
    { initialProps: { mode: 'gate' } },
  );
  await rerender({ mode: 'customer' });
  await tick();
  expect(onOpen).not.toHaveBeenCalled();
});

it('still opens when clearing the tap empties the hook, as Expo does', async () => {
  // The real hook re-renders with null as soon as the response is cleared.
  lastResponse.mockImplementation(() => {
    const [r, setR] = useState<Notifications.NotificationResponse | null>(() =>
      tapped({ type: 'review_request', booking_type: 'hotel', booking_id: UUID }),
    );
    jest.mocked(Notifications.clearLastNotificationResponse).mockImplementation(() => {
      setR(null);
    });
    return r;
  });
  const onOpen = jest.fn();
  await renderHook(() => {
    usePush({ signedIn: true, mode: 'customer', onOpen });
  });
  await tick();
  expect(onOpen).toHaveBeenCalledTimes(1);
});

it.each([
  [{ type: 'review_request', booking_type: 'hotel', booking_id: UUID }, 0],
  [{ type: 'system', link: '/services' }, 1],
])('browsing signed out, %j opens %i pages', async (data, times) => {
  lastResponse.mockReturnValue(tapped(data));
  const onOpen = jest.fn();
  await renderHook(() => {
    usePush({ signedIn: false, mode: 'customer', onOpen });
  });
  await tick();
  expect(onOpen).toHaveBeenCalledTimes(times);
});
