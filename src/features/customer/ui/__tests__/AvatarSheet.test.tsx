import { fireEvent, render, screen } from '@testing-library/react-native';

import { AvatarSheet } from '@/features/customer/ui/AvatarSheet';

const PEOPLE = [
  'Man with a beard',
  'Man with glasses',
  'Man with locs',
  'Older man',
  'Woman with braids',
  'Woman in a gele',
  'Woman in a hijab',
  'Woman with an afro puff',
];

describe('AvatarSheet', () => {
  it('shows the eight people, four tones and initials, with the current ones checked', async () => {
    await render(
      <AvatarSheet
        visible
        avatar={{ person: 'braids', tone: 'deep' }}
        initials="AO"
        onPick={jest.fn()}
        onTone={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    for (const name of PEOPLE) expect(screen.getByRole('radio', { name })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Woman with braids' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Older man' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Deep skin tone' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Light skin tone' })).not.toBeChecked();
  });

  it('picks a person in the current tone, changes tone without closing, or goes back to initials', async () => {
    const onPick = jest.fn();
    const onTone = jest.fn();
    await render(
      <AvatarSheet
        visible
        avatar={{ person: 'braids', tone: 'deep' }}
        initials="AO"
        onPick={onPick}
        onTone={onTone}
        onClose={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Man with locs' }));
    expect(onPick).toHaveBeenLastCalledWith({ person: 'locs', tone: 'deep' });
    await fireEvent.press(screen.getByRole('radio', { name: 'Medium skin tone' }));
    expect(onTone).toHaveBeenLastCalledWith({ person: 'braids', tone: 'medium' });
    await fireEvent.press(screen.getByTestId('avatar-initials'));
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  it('on initials, a tone waits for the next person picked', async () => {
    const onPick = jest.fn();
    await render(
      <AvatarSheet
        visible
        avatar={null}
        initials="AO"
        onPick={onPick}
        onTone={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Brown skin tone' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Light skin tone' }));
    expect(onPick).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Woman in a gele' }));
    expect(onPick).toHaveBeenLastCalledWith({ person: 'gele', tone: 'light' });
  });
});
