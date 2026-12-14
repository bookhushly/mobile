import { render } from '@testing-library/react-native';

import type { TicketView } from '@/features/customer/domain/tickets';
import type { LiveCodes } from '@/features/customer/hooks/useLiveCodes';
import { TicketCard } from '@/features/customer/ui/TicketCard';
import { qrPath } from '@/shared/lib/qrMatrix';

jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => Date.now() } }));
jest.mock('@/features/customer/hooks/useLiveCode', () => ({
  useLiveCode: () => ({ state: { kind: 'loading' }, retry: jest.fn() }),
}));
jest.mock('@/shared/lib/qrMatrix', () => ({
  qrPath: jest.fn(() => ({ size: 21, d: '' })),
}));

const KEYED = 'https://bookhushly.com/t/t9?k=0123456789abcdef0123456789abcdef';

function ticket(p: Partial<TicketView> = {}): TicketView {
  return {
    id: 't9',
    index: 1,
    total: 1,
    type: 'Regular',
    seat: null,
    admittedAt: null,
    printUrl: 'https://bookhushly.com/t/t9',
    away: null,
    ...p,
  };
}

// The booking's codes route answered "no codes" (an offline deploy): the printed code is the fallback.
const codes: LiveCodes = {
  perTicket: false,
  stateOf: () => ({ kind: 'fallback' }),
  retry: jest.fn(),
};

async function show(t: TicketView) {
  await render(
    <TicketCard
      ticket={t}
      active
      liveOnly={false}
      qrSize={200}
      today="2026-10-13"
      onSignIn={jest.fn()}
      holder={null}
      codes={codes}
    />,
  );
}

it('received ticket fallback uses its print url', async () => {
  await show(ticket({ printUrl: KEYED }));
  expect(jest.mocked(qrPath)).toHaveBeenCalledWith(KEYED);
});

it('a ticket never reissued prints the bare link', async () => {
  await show(ticket());
  expect(jest.mocked(qrPath)).toHaveBeenCalledWith('https://bookhushly.com/t/t9');
});
