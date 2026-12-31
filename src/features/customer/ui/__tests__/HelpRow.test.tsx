import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { HelpRow } from '@/features/customer/ui/HelpRow';

const connect = async (on: boolean) => {
  await act(async () => {
    onlineManager.setOnline(on);
    await Promise.resolve();
  });
};
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

it('offers the chat online, and a phone call the moment the phone is offline', async () => {
  const onChat = jest.fn();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<HelpRow sub="If money left your bank" onChat={onChat} testID="help" />);
  await fireEvent.press(screen.getByTestId('help'));
  expect(onChat).toHaveBeenCalledTimes(1);

  await connect(false);
  expect(screen.queryByText('Chat with Nora')).toBeNull();
  expect(screen.getByText('Call 0201 330 9098')).toBeTruthy();
  expect(screen.getByText('If money left your bank')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('help'));
  expect(open).toHaveBeenCalledWith('tel:02013309098');
  expect(onChat).toHaveBeenCalledTimes(1);

  await connect(true);
  expect(screen.getByText('Chat with Nora')).toBeTruthy();
});
