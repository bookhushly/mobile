import { goingLine, goingTickets } from '@/features/customer/domain/checkout/goingWords';

const on = (day: string) => ({ event_date: day, event_end_date: null, event_time: '19:00:00' });
const NOW = Date.parse('2026-12-26T09:00:00Z');

it.each([
  ['2026-12-31', 'Lagos Jazz Night is in 5 days'],
  ['2026-12-27', 'Lagos Jazz Night is tomorrow'],
  ['2026-12-26', 'Lagos Jazz Night is today'],
  ['2026-12-01', 'Lagos Jazz Night'],
])('%s reads "%s"', (day, words) => {
  expect(goingLine('Lagos Jazz Night', on(day), NOW)).toBe(words);
});

it('says an event that runs for days is on now', () => {
  const run = { ...on('2026-12-25'), event_end_date: '2026-12-28' };
  expect(goingLine('Lagos Jazz Night', run, NOW)).toBe('Lagos Jazz Night is on now');
});

it('says only the name before the day is known', () => {
  expect(goingLine('Lagos Jazz Night', null, NOW)).toBe('Lagos Jazz Night');
  expect(goingLine('', on('2026-12-31'), NOW)).toBe('');
});

it('shows the first two tickets, counted out of all of them', () => {
  const t = (ticket_type: string) => ({ ticket_type });
  expect(goingTickets([t('VIP'), t('Regular'), t('Regular')], null)).toEqual([
    { type: 'VIP', place: 'Ticket 1 of 3' },
    { type: 'Regular', place: 'Ticket 2 of 3' },
  ]);
  expect(goingTickets([t('Regular')], null)).toEqual([{ type: 'Regular', place: 'Your ticket' }]);
});

it('uses what was bought while the tickets are being made', () => {
  expect(goingTickets([], { Regular: 2 })).toHaveLength(2);
  expect(goingTickets(null, { Regular: 2 })[1]?.place).toBe('Ticket 2 of 2');
  expect(goingTickets(null, null)).toEqual([]);
});
