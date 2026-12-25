import { render, screen } from '@testing-library/react-native';

import { ListingFooter } from '@/features/customer/ui/ListingFooter';

// Cut to one line, a multi-day date lost its time ("9:00…", 2026-12-25). On a small phone or at
// large text it needs three lines or more, so the footer never limits them.
it.each([
  ['beside the button', false],
  ['above a full-width button', true],
])('never cuts a long event date %s', async (_, external) => {
  const when = 'Wed 13 Jan – Thu 14 Jan · 9:00 am';
  await render(
    <ListingFooter
      price={null}
      when={when}
      label="Get tickets"
      blocked={null}
      onBook={() => undefined}
      external={external}
    />,
  );
  const line = screen.getByText(when);
  expect(line.props.numberOfLines).toBeUndefined();
  // The time wraps as one piece, never "9:00" / "am".
  expect(line.props.children).toBe('Wed 13 Jan – Thu 14 Jan · 9:00\u00a0am');
});
