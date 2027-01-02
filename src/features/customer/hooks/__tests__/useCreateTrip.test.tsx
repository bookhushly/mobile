import { act, renderHook } from '@testing-library/react-native';

import { tripsDb } from '@/features/customer/api/tripsDb';
import { EMPTY_TRIP } from '@/features/customer/domain/trips/trips';
import { plannedTripId, useTripDraft } from '@/features/customer/hooks/useTripDraft';
import { useCreateTrip } from '@/features/customer/hooks/useTrips';
import { ok } from '@/shared/lib/result';

import { makeQueryClient, wrapper } from './customerTestUtils';

jest.mock('@/features/customer/api/tripsDb', () => ({ tripsDb: { create: jest.fn() } }));
let mockN = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `trip-${String((mockN += 1))}` }));

it('leaving while it saves still ends that trip: the next one is another', async () => {
  let land: () => void = () => undefined;
  jest.mocked(tripsDb.create).mockReturnValue(
    new Promise((r) => {
      land = () => {
        r(ok('trip-1'));
      };
    }),
  );
  const { result, unmount } = await renderHook(() => useCreateTrip('u1'), {
    wrapper: wrapper(makeQueryClient()),
  });
  useTripDraft.getState().patch({ name: 'Lagos' });
  await act(async () => {
    result.current.mutate({ tripId: plannedTripId(), draft: { ...EMPTY_TRIP, name: 'Lagos' } });
    await Promise.resolve();
  });
  await unmount();
  await act(async () => {
    land();
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(useTripDraft.getState().draft.name).toBe('');
  expect(plannedTripId()).toBe('trip-2');
});
