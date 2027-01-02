import {
  payWords,
  ticketPath,
  ticketStub,
  type PayWordsState,
} from '@/features/customer/domain/checkout/payWords';

const ADA = { event: true, firstName: 'Ada', clearing: false };

describe('payWords', () => {
  it('speaks to the person, and still reads well without a name', () => {
    expect(payWords('review', ADA).title).toBe('Nearly yours, Ada');
    expect(payWords('review', { ...ADA, firstName: null }).title).toBe('Nearly yours');
    expect(payWords('review', ADA).line).toBe('Check your tickets, then pay.');
    expect(payWords('review', { ...ADA, event: false }).line).toBe('Check your stay, then pay.');
  });

  it('says you weren’t charged only when Paystack refused or never opened', () => {
    const states: PayWordsState[] = [
      'review',
      'checking',
      'unconfirmed',
      'stillChecking',
      'pendingElsewhere',
      'holdEnded',
      'cancelled',
    ];
    for (const s of states)
      for (const clearing of [true, false])
        expect(payWords(s, { ...ADA, clearing }).line ?? '').not.toMatch(/weren’t charged/);
    expect(payWords('failed', ADA).line).toMatch(/weren’t charged/);
    expect(payWords('startError', ADA).line).toMatch(/weren’t charged just now/);
  });

  it.each(['checking', 'unconfirmed', 'stillChecking'] as const)(
    '%s shows the steps, and asks them not to pay again',
    (s) => {
      const w = payWords(s, ADA);
      expect(w.steps.map((x) => x.at)).toEqual(['done', 'waiting', 'next']);
      expect(w.line).toMatch(/don’t pay again yet/);
    },
  );

  it('a payment Paystack is still clearing warns about paying twice, wherever it is seen', () => {
    for (const s of ['unconfirmed', 'stillChecking', 'pendingElsewhere'] as const) {
      const w = payWords(s, { ...ADA, clearing: true });
      expect(w.title).toBe('Your payment is still going through, Ada');
      expect(w.line).toBe('Paying again now could charge you twice.');
    }
  });

  it('a check that failed never hides an earlier payment that may still land', () => {
    const clearing = { ...ADA, clearing: true };
    for (const start of [
      undefined,
      { words: 'Couldn’t start payment. Check again.', again: false },
    ]) {
      const w = payWords('startError', { ...clearing, ...(start === undefined ? {} : { start }) });
      expect(w.title).toBe('Your earlier payment is still going through, Ada');
      expect(w.line).toMatch(/could charge you twice/);
      expect(w.line).not.toMatch(/weren’t charged/);
    }
    expect(payWords('holdEnded', clearing).line).toMatch(/may still go through/);
    expect(payWords('holdEnded', ADA).line).toBe('Start again to book them.');
  });

  it('taken but not matched: our team has it, never "still going through"', () => {
    const taken = { ...ADA, clearing: true, taken: true };
    for (const s of ['startError', 'unconfirmed', 'stillChecking', 'pendingElsewhere'] as const) {
      const w = payWords(s, taken);
      expect(w.title).toBe('We’ve got your payment, but something doesn’t match');
      expect(w.line).toBe('Our team is checking it, so please don’t pay again.');
      expect(w.help).not.toBeNull();
      expect(w.steps).toEqual([]);
    }
    expect(payWords('holdEnded', taken).line).toMatch(/Our team is checking it/);
  });

  it('a refusal keeps its own words, the rest of them on the next line', () => {
    const say = (words: string) =>
      payWords('startError', { ...ADA, start: { words, again: false } });
    expect(say('This booking’s price couldn’t be confirmed. Start again')).toMatchObject({
      title: 'This booking’s price couldn’t be confirmed',
      line: 'Start again.',
    });
    expect(say('Booking not found')).toMatchObject({ title: 'Booking not found', line: null });
    expect(say('Payment isn’t available for this test listing. No money was taken.')).toMatchObject(
      { line: 'No money was taken.' },
    );
  });

  it('a stay ends in a booked stay, not in tickets', () => {
    expect(payWords('checking', { ...ADA, event: false }).steps[2]?.title).toBe(
      'Your stay is booked',
    );
  });
});

describe('ticketStub', () => {
  it('names one kind, with what each cost', () => {
    expect(ticketStub({ Regular: 2 }, 30000)).toEqual({
      title: '2 Regular tickets',
      sub: null,
      each: 15000,
    });
    expect(ticketStub({ Regular: 1 }, 15000)).toEqual({
      title: '1 Regular ticket',
      sub: null,
      each: null,
    });
  });
  it('leaves "each" out when a code makes it uneven, or it is free', () => {
    expect(ticketStub({ Regular: 3 }, 10000)?.each).toBeNull();
    expect(ticketStub({ Regular: 2 }, 0)?.each).toBeNull();
  });
  it('doesn’t say ticket twice', () => {
    expect(ticketStub({ 'VIP table for two': 2 }, 120000)?.title).toBe('2 × VIP table for two');
  });
  it('counts several kinds together', () => {
    expect(ticketStub({ Regular: 2, VIP: 1, Early: 0 }, 90000)).toEqual({
      title: '3 tickets',
      sub: '2 Regular, 1 VIP',
      each: null,
    });
  });
  it('is null when nothing is known', () => {
    expect(ticketStub(null, 1)).toBeNull();
    expect(ticketStub({}, 1)).toBeNull();
  });
});

it('ticketPath bites both sides at the tear and closes', () => {
  const p = ticketPath(400, 280, 200, 16, 12);
  expect(p).toContain('V188A12 12 0 0 0 400 212');
  expect(p).toContain('V212A12 12 0 0 0 0 188');
  expect(p.endsWith('Z')).toBe(true);
});
