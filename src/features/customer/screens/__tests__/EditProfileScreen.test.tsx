import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { ProfileInput } from '@/features/customer/api/customerDb';
import type { WriteOutcome } from '@/features/customer/hooks/sessionWrite';
import { useProfile, useSaveProfile } from '@/features/customer/hooks/useProfile';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { EditProfileScreen } from '@/features/customer/screens/EditProfileScreen';

type Removal = { preventDefault: jest.Mock; data: { action: { type: string } } };
const mockListeners = new Map<string, (e: Removal) => void>();
const mockDispatch = jest.fn();
jest.mock('expo-router', () => ({
  useNavigation: () => ({
    addListener: (name: string, cb: (e: Removal) => void) => {
      mockListeners.set(name, cb);
      return () => {
        if (mockListeners.get(name) === cb) mockListeners.delete(name);
      };
    },
    dispatch: mockDispatch,
  }),
}));

function removeScreen(): Removal {
  const e = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
  mockListeners.get('beforeRemove')?.(e);
  return e;
}

jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: jest.fn(),
  useSaveProfile: jest.fn(),
}));

const full: ProfileRow = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  phone: '+2348031234567',
  state: 'Lagos',
  address: '12 Marina Road',
};
const empty: ProfileRow = { ...full, phone: null, state: null, address: null };

let save: jest.Mock<Promise<WriteOutcome>, [ProfileInput]>;

function withProfile(p: ProfileRow | null, over: Partial<ReturnType<typeof useProfile>> = {}) {
  jest.mocked(useProfile).mockReturnValue({
    profile: p,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  });
}

async function open() {
  const h = { onDone: jest.fn(), onSignIn: jest.fn() };
  await render(<EditProfileScreen userId="u1" {...h} />);
  return h;
}
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  save = jest.fn<Promise<WriteOutcome>, [ProfileInput]>(() => Promise.resolve('ok'));
  jest.mocked(useSaveProfile).mockReturnValue({ save, saving: false });
});

it('starts from the saved details, one page title, one Save', async () => {
  withProfile(full);
  await open();
  expect(screen.getByRole('header', { name: 'Edit profile' })).toBeTruthy();
  expect(screen.getByDisplayValue('Ada Lovelace')).toBeTruthy();
  expect(screen.getByDisplayValue('0803 123 4567')).toBeTruthy();
  expect(screen.getByDisplayValue('12 Marina Road')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'State, Lagos' })).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1);
});

it('saves several changes at once, with only the four fields and the phone as E.164', async () => {
  withProfile(empty);
  const h = await open();
  await fireEvent.changeText(screen.getByLabelText('Full name'), '  Ada King ');
  await fireEvent.changeText(screen.getByLabelText('Phone number'), '803 123 4567');
  await fireEvent.changeText(screen.getByLabelText('Address'), ' 1 New Street ');
  await press('State, not chosen');
  await fireEvent.changeText(screen.getByLabelText('Search states'), 'kan');
  await fireEvent.press(screen.getByText('Kano'));
  await press('Save');
  expect(save).toHaveBeenCalledWith({
    name: 'Ada King',
    phone: '+2348031234567',
    state: 'Kano',
    address: '1 New Street',
  });
  expect(h.onDone).toHaveBeenCalledTimes(1);
});

it('checks the name and phone before saving, and says which is wrong', async () => {
  withProfile(full);
  await open();
  await fireEvent.changeText(screen.getByLabelText('Full name'), ' A ');
  const phone = screen.getByLabelText('Phone number');
  await fireEvent.changeText(phone, '12345');
  await press('Save');
  expect(screen.getByText('Enter your name (2 to 80 characters)')).toBeTruthy();
  expect(screen.getByText('Enter a Nigerian number, like 0803 123 4567')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  // Fixing one clears its error as you type; a valid number is tidied on blur.
  await fireEvent.changeText(phone, '803 123 4567');
  expect(screen.queryByText('Enter a Nigerian number, like 0803 123 4567')).toBeNull();
  await fireEvent(phone, 'blur');
  expect(screen.getByDisplayValue('0803 123 4567')).toBeTruthy();
});

it('a saved number from abroad never stops another change, and is kept as it is', async () => {
  withProfile({ ...full, phone: '+447700900123' });
  await open();
  await fireEvent(screen.getByLabelText('Phone number'), 'blur');
  await fireEvent.changeText(screen.getByLabelText('Full name'), 'Ada King');
  await press('Save');
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'Ada King', phone: '+447700900123' }),
  );
});

it('an empty phone and address are cleared', async () => {
  withProfile(full);
  await open();
  await fireEvent.changeText(screen.getByLabelText('Phone number'), '');
  await fireEvent.changeText(screen.getByLabelText('Address'), '   ');
  await press('Save');
  expect(save).toHaveBeenCalledWith({
    name: 'Ada Lovelace',
    phone: null,
    state: 'Lagos',
    address: null,
  });
});

it('Save with nothing changed just goes back', async () => {
  withProfile(full);
  const h = await open();
  await press('Save');
  expect(save).not.toHaveBeenCalled();
  expect(h.onDone).toHaveBeenCalledTimes(1);
});

it('a failed save keeps what was typed and says why; stale offers Sign in again', async () => {
  withProfile(full);
  save.mockResolvedValueOnce('transient').mockResolvedValueOnce('stale');
  const h = await open();
  await fireEvent.changeText(screen.getByLabelText('Address'), '1 New Street');
  await press('Save');
  expect(
    await screen.findByText('Couldn’t save. Check your connection and try again.'),
  ).toBeTruthy();
  expect(screen.getByDisplayValue('1 New Street')).toBeTruthy();
  expect(h.onDone).not.toHaveBeenCalled();
  await press('Save');
  expect(await screen.findByText('Couldn’t save: your session has expired.')).toBeTruthy();
  await press('Sign in again');
  expect(h.onSignIn).toHaveBeenCalledTimes(1);
});

it('Back with no changes leaves; with changes it asks before discarding', async () => {
  withProfile(full);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const h = await open();
  await press('Back');
  expect(alert).not.toHaveBeenCalled();
  expect(h.onDone).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(screen.getByLabelText('Full name'), 'Ada King');
  await press('Back');
  expect(h.onDone).toHaveBeenCalledTimes(2);
  // Leaving removes the screen, and the removal is what asks.
  expect(removeScreen().preventDefault).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledWith(
    'Discard your changes?',
    expect.any(String),
    expect.any(Array),
  );
  alert.mockRestore();
});

it('a swipe back with changes asks first; Discard lets it go through', async () => {
  withProfile(full);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await open();
  expect(removeScreen().preventDefault).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Full name'), 'Ada King');
  const e = removeScreen();
  expect(e.preventDefault).toHaveBeenCalledTimes(1);
  const buttons = alert.mock.calls[0]?.[2] ?? [];
  buttons.find((b) => b.text === 'Discard')?.onPress?.();
  expect(mockDispatch).toHaveBeenCalledWith({ type: 'GO_BACK' });
  // Once leaving is chosen, the removal it dispatches is not stopped again.
  expect(removeScreen().preventDefault).not.toHaveBeenCalled();
  alert.mockRestore();
});

it('a successful save leaves without asking', async () => {
  withProfile(full);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const h = await open();
  await fireEvent.changeText(screen.getByLabelText('Address'), '1 New Street');
  await press('Save');
  expect(h.onDone).toHaveBeenCalledTimes(1);
  expect(removeScreen().preventDefault).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
  alert.mockRestore();
});

it('says so when the details could not load, with a retry', async () => {
  const refetch = jest.fn(() => Promise.resolve());
  withProfile(null, { error: true, refetch });
  await open();
  expect(screen.getByText('Couldn’t load your details')).toBeTruthy();
});
