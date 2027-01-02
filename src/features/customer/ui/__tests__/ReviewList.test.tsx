import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import { ReviewItem } from '@/features/customer/ui/ReviewList';

const review = {
  id: 'r1',
  rating: 1,
  comment: 'Rude words',
  customerName: 'Ada',
  createdAt: null,
  verified: false,
  vendorResponse: null,
} as Parameters<typeof ReviewItem>[0]['r'];

it('a review can be reported, and the email says which one', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<ReviewItem r={review} />);
  await fireEvent.press(screen.getByRole('link', { name: 'Report this review by Ada' }));
  expect(open).toHaveBeenCalledWith(
    'mailto:support@bookhushly.com?subject=Report%20a%20review%20r1',
  );
});

it('with no mail app it says where to write', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('none'));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<ReviewItem r={review} />);
  await fireEvent.press(screen.getByRole('link', { name: 'Report this review by Ada' }));
  await waitFor(() => {
    expect(alert).toHaveBeenCalledWith(
      'Report this review',
      'Email support@bookhushly.com and mention review r1.',
    );
  });
});
