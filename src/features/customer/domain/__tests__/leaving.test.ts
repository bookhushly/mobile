import { stake } from '@/features/customer/domain/leaving';

// Shaped like useMyBookings' lists: past bookings are there too and must not count.
const lists = (today: number, upcoming: number, past: number) => ({
  today: Array.from({ length: today }),
  upcoming: Array.from({ length: upcoming }),
  past: Array.from({ length: past }),
});
const trip = (status: 'planning' | 'active' | 'completed' | 'cancelled') => ({ status });

describe('stake (what deleting the account would take away)', () => {
  it('counts bookings still to come (today and later) and trips not finished', () => {
    expect(
      stake(lists(1, 2, 3), [
        trip('planning'),
        trip('active'),
        trip('completed'),
        trip('cancelled'),
      ]),
    ).toEqual({ bookings: 3, trips: 2 });
  });

  it('is null while either is unknown, so nothing is understated', () => {
    expect(stake(null, [])).toBeNull();
    expect(stake(lists(0, 0, 0), undefined)).toBeNull();
  });

  it('is zero for a fresh account', () => {
    expect(stake(lists(0, 0, 0), [])).toEqual({ bookings: 0, trips: 0 });
  });
});
