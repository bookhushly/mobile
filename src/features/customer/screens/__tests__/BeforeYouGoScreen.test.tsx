import { fireEvent, render, screen } from '@testing-library/react-native';

import { BeforeYouGoScreen } from '@/features/customer/screens/BeforeYouGoScreen';
import { PrivacyDataScreen } from '@/features/customer/screens/PrivacyDataScreen';

const handlers = () => ({
  onBack: jest.fn(),
  onTurnOffNotifications: jest.fn(),
  onSignOut: jest.fn(),
  onHelp: jest.fn(),
  onContinue: jest.fn(),
});

describe('BeforeYouGoScreen', () => {
  it('says what would be lost, with keeping as the main action', async () => {
    const h = handlers();
    await render(<BeforeYouGoScreen stake={{ bookings: 2, trips: 1 }} {...h} />);
    expect(screen.getByLabelText('Upcoming bookings: 2')).toBeTruthy();
    expect(screen.getByLabelText('Trips you’re planning: 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep my account' }));
    expect(h.onBack).toHaveBeenCalled();
    expect(h.onContinue).not.toHaveBeenCalled();
  });

  it('lets a person go on to delete in one plain tap', async () => {
    const h = handlers();
    await render(<BeforeYouGoScreen stake={{ bookings: 0, trips: 0 }} {...h} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue to delete' }));
    expect(h.onContinue).toHaveBeenCalled();
  });

  it('leaves the losses out when there are none, or while they are unknown', async () => {
    const h = handlers();
    const { rerender } = await render(
      <BeforeYouGoScreen stake={{ bookings: 0, trips: 0 }} {...h} />,
    );
    expect(screen.queryByText('You’d lose access to')).toBeNull();
    await rerender(<BeforeYouGoScreen stake={null} {...h} />);
    expect(screen.queryByText('You’d lose access to')).toBeNull();
  });

  it('offers the smaller steps', async () => {
    const h = handlers();
    await render(<BeforeYouGoScreen stake={null} {...h} />);
    await fireEvent.press(screen.getByText('Turn off notifications'));
    await fireEvent.press(screen.getByText('Sign out on this phone'));
    await fireEvent.press(screen.getByText('Tell us what went wrong'));
    expect(h.onTurnOffNotifications).toHaveBeenCalled();
    expect(h.onSignOut).toHaveBeenCalled();
    expect(h.onHelp).toHaveBeenCalled();
  });
});

describe('PrivacyDataScreen', () => {
  it('keeps Delete account findable, as the last row', async () => {
    const onDeleteAccount = jest.fn();
    await render(
      <PrivacyDataScreen
        onBack={jest.fn()}
        onPrivacyPolicy={jest.fn()}
        onNotificationSettings={jest.fn()}
        onDeleteAccount={onDeleteAccount}
      />,
    );
    await fireEvent.press(screen.getByTestId('privacy-delete-account'));
    expect(onDeleteAccount).toHaveBeenCalled();
  });
});
