import { render, screen } from '@testing-library/react-native';

import { ListingFooter } from '@/features/customer/ui/ListingFooter';

it.each([
  ['beside the button', false],
  ['above a full-width button', true],
])('says what the price is for %s', async (_, external) => {
  await render(
    <ListingFooter
      price={{ amount: 15000 }}
      priceLabel="Tickets from"
      label="Get tickets"
      blocked={null}
      onBook={() => undefined}
      external={external}
    />,
  );
  expect(screen.getByText('Tickets from')).toBeTruthy();
  expect(screen.getByLabelText('15,000 naira')).toBeTruthy();
});
