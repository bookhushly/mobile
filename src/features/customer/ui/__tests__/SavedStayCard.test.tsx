import { render, screen } from '@testing-library/react-native';

import { SavedStayCard } from '@/features/customer/ui/SavedStayCard';

it('says "Sold out" on its own line, so a long venue can’t cut it off', async () => {
  const line = 'Tue 26 Jan · 9:00 am · The Landmark Centre, Water Corporation Drive, Lagos';
  await render(
    <SavedStayCard
      card={{
        item: {
          id: 's1',
          listingId: 'e1',
          kind: 'event',
          title: 'Tech Fair',
          image: null,
          location: null,
          createdAt: '2026-10-12T10:00:00.000Z',
        },
        title: 'Tech Fair',
        image: null,
        state: 'live',
        line,
        note: 'Sold out',
        price: null,
        tag: 'Night 2 of your stay',
      }}
      onOpen={jest.fn()}
      onToggle={jest.fn()}
    />,
  );
  expect(screen.getByText('Sold out')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `Tech Fair, Night 2 of your stay, ${line}, Sold out` }),
  ).toBeTruthy();
});
