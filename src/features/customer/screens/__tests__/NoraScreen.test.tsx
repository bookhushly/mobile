import { fireEvent, render, screen } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { AccessibilityInfo, Linking, Platform } from 'react-native';

import { EMPTY_THREAD, type ChatItem, type NoraThread } from '@/features/customer/domain/nora';
import { useNora } from '@/features/customer/hooks/useNora';
import { NoraScreen } from '@/features/customer/screens/NoraScreen';
import { color } from '@/shared/theme';

jest.mock('@/features/customer/hooks/useNora', () => ({ useNora: jest.fn() }));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));

let mockAgreed: boolean | null = true;
const mockAgree = jest.fn();
jest.mock('@/features/customer/hooks/useNoraConsent', () => ({
  useNoraConsent: () => ({ agreed: mockAgreed, agree: mockAgree }),
}));

type Nora = ReturnType<typeof useNora>;

function withNora(over: Partial<Nora> = {}, thread: Partial<NoraThread> = {}) {
  const n: Nora = {
    thread: { ...EMPTY_THREAD, ...thread },
    phase: 'bot',
    loading: false,
    loadFailed: false,
    reload: jest.fn(),
    busy: false,
    typing: false,
    canSend: true,
    limited: false,
    off: false,
    assignedName: null,
    handoffFailed: false,
    livePaused: false,
    send: jest.fn(() => true),
    retry: jest.fn(),
    handOff: jest.fn(),
    ...over,
  };
  jest.mocked(useNora).mockReturnValue(n);
  return n;
}

const msg = (
  key: string,
  role: 'user' | 'assistant' | 'agent',
  content: string,
  over = {},
): ChatItem => ({
  kind: 'message',
  key,
  serverId: key,
  role,
  content,
  delivery: 'sent',
  failNote: null,
  ...over,
});

const open = () => render(<NoraScreen userId="u1" onBack={jest.fn()} />);

const AI = 'Replies come from an AI assistant. Don’t share card details or passwords.';

beforeEach(() => {
  jest.clearAllMocks();
  mockAgreed = true;
});
afterEach(() => {
  jest.restoreAllMocks();
});

it.each([null, false])('agreed: %s → the chat isn’t started', async (agreed) => {
  mockAgreed = agreed;
  withNora();
  await open();
  expect(useNora).not.toHaveBeenCalled();
});

it('asks before anything goes to the AI provider, with email as the other way', async () => {
  mockAgreed = false;
  const mail = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await open();
  expect(screen.getByText(/our AI provider, .* and our analytics provider/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Email us instead' }));
  expect(mail).toHaveBeenCalledWith('mailto:support@bookhushly.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Agree and chat' }));
  expect(mockAgree).toHaveBeenCalledTimes(1);
});

it('greets locally, with the AI notice, and offers a person while Nora answers', async () => {
  withNora();
  await open();
  expect(screen.getByText(/Hi, I’m Nora, Bookhushly’s assistant/)).toBeTruthy();
  expect(screen.getByTestId('nora-greeting')).toHaveTextContent(new RegExp(AI));
  // Also above the composer until the first message.
  expect(screen.getByTestId('nora-ai-notice')).toHaveTextContent(AI);
  expect(screen.getByRole('button', { name: 'Talk to a person' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Nora' })).toBeTruthy();
});

it('labels Nora and agent messages, and shows the user’s own', async () => {
  withNora(
    {},
    {
      items: [
        msg('a', 'user', 'My payment failed'),
        msg('b', 'assistant', 'Sorry to hear that'),
        msg('c', 'agent', 'I’m looking now'),
      ],
    },
  );
  await open();
  expect(screen.getByText('My payment failed')).toBeTruthy();
  expect(screen.getByText('Bookhushly support')).toBeTruthy();
  expect(screen.getAllByText('Nora').length).toBeGreaterThan(1);
});

it('Send sends the draft and clears it; disabled while empty', async () => {
  const n = withNora();
  await open();
  expect(screen.getByTestId('nora-send')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('nora-input'), 'How do refunds work?');
  await fireEvent.press(screen.getByTestId('nora-send'));
  expect(n.send).toHaveBeenCalledWith('How do refunds work?');
  expect(screen.getByTestId('nora-input').props.value).toBe('');
});

it('shows the counter only from 400 characters', async () => {
  withNora();
  await open();
  await fireEvent.changeText(screen.getByTestId('nora-input'), 'x'.repeat(399));
  expect(screen.queryByTestId('nora-counter')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('nora-input'), 'x'.repeat(400));
  expect(screen.getByText('400 / 500')).toBeTruthy();
});

it('a failed message says Not sent with the reason and Try again', async () => {
  const n = withNora(
    {},
    {
      items: [
        msg('k1', 'user', 'Hello', {
          delivery: 'failed',
          failNote: 'Couldn’t reach Nora. Try again.',
        }),
      ],
    },
  );
  await open();
  expect(screen.getByText('Not sent')).toBeTruthy();
  expect(screen.getByText('Couldn’t reach Nora. Try again.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
  expect(n.retry).toHaveBeenCalledWith('k1');
});

it('the hourly limit: the server line, a note, and no Send or Try again', async () => {
  withNora(
    { limited: true, canSend: false },
    {
      items: [
        msg('k1', 'user', 'Hi', { delivery: 'failed' }),
        { kind: 'notice', key: 'n1', text: 'You’ve reached the message limit.' },
      ],
    },
  );
  await open();
  expect(screen.getByText('You’ve reached the message limit.')).toBeTruthy();
  expect(screen.getByText('You can send more in an hour, or talk to a person.')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Try again' })).toBeNull();
  expect(screen.getByTestId('nora-send')).toBeDisabled();
});

it.each([
  ['waiting', 'Waiting for a person. Replies appear here.'],
  ['human', 'You’re talking to Bookhushly support'],
  ['closed', 'This chat was closed. Send a message to start a new one.'],
] as const)('%s shows its status line instead of Talk to a person', async (phase, line) => {
  withNora({ phase });
  await open();
  expect(screen.getByText(line)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Talk to a person' })).toBeNull();
});

it('names the person helping when the server has their first name', async () => {
  withNora({ phase: 'human', assignedName: 'Ada' });
  await open();
  expect(screen.getByText('Ada from Bookhushly is helping you.')).toBeTruthy();
  expect(screen.getByTestId('nora-status-line')).toHaveProp('numberOfLines', 2);
});

it('Nora switched off: a note, the support email, no Send; a person can still be asked', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  withNora({ off: true, canSend: false });
  await open();
  expect(
    screen.getByText('Nora isn’t answering right now. You can still talk to a person.'),
  ).toBeTruthy();
  expect(screen.getByTestId('nora-send')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Talk to a person' })).toBeTruthy();
  await fireEvent.press(screen.getByTestId('nora-note-link'));
  expect(openURL).toHaveBeenCalledWith('mailto:support@bookhushly.com');
  openURL.mockRestore();
});

it('opens the conversation it is given', async () => {
  withNora();
  await render(<NoraScreen userId="u1" onBack={jest.fn()} conversationId="c7" />);
  expect(jest.mocked(useNora)).toHaveBeenCalledWith('u1', undefined, 'c7');
});

it('Talk to a person hands off; a failed handoff says so', async () => {
  const n = withNora({ handoffFailed: true });
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Talk to a person' }));
  expect(n.handOff).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Couldn’t reach support. Try again.')).toBeTruthy();
});

it('typing and live-paused lines', async () => {
  withNora({ typing: true, livePaused: true });
  await open();
  expect(screen.getByText('Nora is typing…')).toBeTruthy();
  expect(screen.getByText('Live updates paused')).toBeTruthy();
});

it('only bookhushly links open, in the in-app browser', async () => {
  withNora(
    {},
    {
      items: [
        msg(
          'b',
          'assistant',
          'See [help](https://bookhushly.com/help) or [bookhushly.com](https://evil.example)',
        ),
      ],
    },
  );
  await open();
  await fireEvent.press(screen.getByText('help'));
  expect(openBrowserAsync).toHaveBeenCalledWith('https://bookhushly.com/help');
  expect(screen.getByText(/bookhushly\.com \(https:\/\/evil\.example\)/)).toBeTruthy();
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

it('a failed load offers to try again, never an empty chat', async () => {
  const n = withNora({ loadFailed: true });
  await open();
  expect(screen.getByText('Couldn’t load your chat')).toBeTruthy();
  expect(screen.queryByText(/Hi, I’m Nora/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Try again/ }));
  expect(n.reload).toHaveBeenCalled();
});

it('no greeting or composer notice once there is a conversation or a message', async () => {
  withNora({}, { conversationId: 'c1', items: [msg('a', 'user', 'Hi')] });
  await open();
  expect(screen.queryByText(/Hi, I’m Nora/)).toBeNull();
  expect(screen.queryByTestId('nora-ai-notice')).toBeNull();
});

it('a resumed conversation without a user message keeps the composer notice only', async () => {
  withNora({ phase: 'human' }, { conversationId: 'c1', items: [msg('b', 'agent', 'Hello')] });
  await open();
  expect(screen.queryByText(/Hi, I’m Nora/)).toBeNull();
  expect(screen.getByTestId('nora-ai-notice')).toBeTruthy();
});

it('closed: failed messages offer no Try again; the composer is the way on', async () => {
  withNora(
    { phase: 'closed' },
    {
      conversationId: 'c1',
      items: [msg('k1', 'user', 'Hi', { delivery: 'failed', failNote: 'x' })],
    },
  );
  await open();
  expect(screen.getByText('Not sent')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Try again' })).toBeNull();
});

it('a sending message is read as sending', async () => {
  withNora({}, { items: [msg('k1', 'user', 'Hi there', { delivery: 'sending', serverId: null })] });
  await open();
  expect(screen.getByLabelText('Sending: Hi there')).toBeTruthy();
});

it('transient failures are neutral, not red', async () => {
  withNora(
    { handoffFailed: true },
    { items: [msg('k1', 'user', 'Hi', { delivery: 'failed', failNote: 'x' })] },
  );
  await open();
  expect(screen.getByText('Not sent')).toHaveStyle({ color: color.textSecondary });
  expect(screen.getByTestId('nora-handoff-failed')).toBeTruthy();
});

describe('screen reader announcements (iOS)', () => {
  let said: jest.SpyInstance;
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    said = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
  });

  it('announces a new reply with who wrote it, typing, and status changes', async () => {
    withNora({}, { conversationId: 'c1', items: [msg('a', 'user', 'Hi')] });
    await open();
    expect(said).not.toHaveBeenCalled();
    withNora({ typing: true }, { conversationId: 'c1', items: [msg('a', 'user', 'Hi')] });
    await screen.rerender(<NoraScreen userId="u1" onBack={jest.fn()} />);
    expect(said).toHaveBeenLastCalledWith('Nora is typing');
    withNora(
      {},
      { conversationId: 'c1', items: [msg('a', 'user', 'Hi'), msg('b', 'assistant', 'Hello')] },
    );
    await screen.rerender(<NoraScreen userId="u1" onBack={jest.fn()} />);
    expect(said).toHaveBeenLastCalledWith('Nora: Hello');
    withNora(
      { phase: 'human' },
      {
        conversationId: 'c1',
        items: [
          msg('a', 'user', 'Hi'),
          msg('b', 'assistant', 'Hello'),
          msg('c', 'agent', 'I’m here'),
        ],
      },
    );
    await screen.rerender(<NoraScreen userId="u1" onBack={jest.fn()} />);
    expect(said).toHaveBeenCalledWith('Bookhushly support: I’m here');
    expect(said).toHaveBeenCalledWith('You’re talking to Bookhushly support');
  });

  it('a conversation loaded on opening is not read out', async () => {
    withNora({ loading: true });
    await open();
    withNora(
      { phase: 'human' },
      { conversationId: 'c1', items: [msg('c', 'agent', 'Earlier reply')] },
    );
    await screen.rerender(<NoraScreen userId="u1" onBack={jest.fn()} />);
    expect(said).not.toHaveBeenCalledWith('Bookhushly support: Earlier reply');
  });
});
