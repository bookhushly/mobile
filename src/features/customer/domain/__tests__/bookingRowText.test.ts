import { failedRequestsLine, rowText, statusWord } from '@/features/customer/domain/bookingRowText';
import type { MyBooking } from '@/features/customer/domain/myBookings';

function booking(p: Partial<MyBooking> = {}): MyBooking {
  return {
    kind: 'hotel',
    id: 'b1',
    title: 'The Lagoon House',
    place: 'Ikoyi, Lagos',
    start: '2027-01-22',
    end: '2027-01-29',
    time: '14:00',
    status: 'Confirmed',
    tone: 'success',
    paid: true,
    pending: false,
    when: 'upcoming',
    next: 'Check-in Fri 22 Jan from 2:00 pm',
    imageUrl: null,
    createdAt: null,
    ...p,
  };
}
const TODAY = '2026-12-25';

describe('rowText', () => {
  it('leads an upcoming stay with how soon it is, then its dates and nights', () => {
    expect(rowText(booking(), TODAY)).toEqual({ lead: 'In 28 days', line: '22–29 Jan · 7 nights' });
  });

  it('gives an event its day and time, without the place', () => {
    const b = booking({
      kind: 'event',
      start: '2026-12-26',
      end: '2026-12-26',
      time: '20:00',
      place: 'Terra Kulture',
    });
    expect(rowText(b, TODAY)).toEqual({ lead: 'Tomorrow', line: 'Sat 26 Dec · 8:00 pm' });
  });

  it('leads a past booking with what it was: its status is already on the pill', () => {
    const b = booking({ when: 'past', status: 'Checked out', next: 'Stayed 22–29 Jan' });
    expect(rowText(b, TODAY).lead).toBe('Hotel stay');
  });

  it('keeps “Attended” for a past event they were scanned into', () => {
    const b = booking({ kind: 'event', when: 'past', next: 'Attended' });
    expect(rowText(b, TODAY).lead).toBe('Event · Attended');
  });
});

describe('statusWord', () => {
  it('says what to do when a booking is unpaid, else the status', () => {
    expect(statusWord(booking({ pending: true, status: 'Pending payment' }))).toBe('Finish paying');
    expect(statusWord(booking())).toBe('Confirmed');
  });
});

describe('failedRequestsLine', () => {
  it('names only what failed', () => {
    expect(failedRequestsLine({ cars: true, logistics: false, security: false })).toBe(
      'Car rentals',
    );
    expect(failedRequestsLine({ cars: false, logistics: true, security: true })).toBe(
      'Deliveries and security',
    );
    expect(failedRequestsLine({ cars: true, logistics: true, security: true })).toBe(
      'Car rentals, deliveries and security',
    );
  });

  it('is null when nothing failed', () => {
    expect(failedRequestsLine({ cars: false, logistics: false, security: false })).toBeNull();
  });
});
