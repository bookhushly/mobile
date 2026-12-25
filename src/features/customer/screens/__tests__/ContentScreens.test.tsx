import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { AccessibilityInfo, Linking, ScrollView } from 'react-native';

import { fetchHelp, fetchLegal } from '@/features/customer/api/contentApi';
import { HelpScreen } from '@/features/customer/screens/HelpScreen';
import { HelpTopicScreen } from '@/features/customer/screens/HelpTopicScreen';
import { LegalScreen } from '@/features/customer/screens/LegalScreen';
import { contactUrl } from '@/features/customer/ui/LegalBlocks';
import { err, ok } from '@/shared/lib/result';

import { makeQueryClient, wrapper } from '../../hooks/__tests__/customerTestUtils';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/features/customer/api/contentApi', () => ({
  fetchHelp: jest.fn(),
  fetchLegal: jest.fn(),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));

const legal = jest.mocked(fetchLegal);
const help = jest.mocked(fetchHelp);

let qc: QueryClient;
beforeEach(() => {
  jest.clearAllMocks();
  qc = makeQueryClient();
  legal.mockResolvedValue(
    ok({
      title: 'Terms of Service',
      updated: 'January 2025',
      sections: [
        { id: 'intro', title: '1. Introduction', blocks: [{ type: 'p', text: 'Welcome.' }] },
        {
          id: 'contact',
          title: '2. Contact',
          blocks: [{ type: 'contact', items: [{ label: 'Email', value: 'legal@bookhushly.com' }] }],
        },
      ],
    }),
  );
  help.mockResolvedValue(
    ok({
      categories: [
        {
          id: 'booking',
          title: 'Booking Services',
          icon: 'search',
          faqs: [
            { question: 'Can I cancel my booking?', answer: 'Yes, policies vary.' },
            { question: 'How do I book?', answer: 'Pick one and pay.' },
          ],
        },
        {
          id: 'safety',
          title: 'Safety & Trust',
          icon: 'new-icon',
          faqs: [{ question: 'Is my data safe?', answer: 'We follow strict policies.' }],
        },
      ],
    }),
  );
});
afterEach(() => {
  qc.clear();
});

describe('Terms and Privacy', () => {
  it('shows the whole document on one page, and jumps to a section', async () => {
    const scrollTo = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => undefined);
    await render(<LegalScreen slug="terms" onBack={jest.fn()} />, { wrapper: wrapper(qc) });
    expect(await screen.findByText('Last updated January 2025')).toBeTruthy();
    expect(legal).toHaveBeenCalledWith({}, 'terms', expect.anything());
    expect(screen.getByRole('header', { name: '1. Introduction' })).toBeTruthy();
    expect(screen.getByText('Welcome.')).toBeTruthy();
    expect(screen.getByRole('header', { name: '2. Contact' })).toBeTruthy();
    await fireEvent(screen.getByTestId('section-contact'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 640, width: 358, height: 100 } },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Jump to a section' }));
    const dismissed = screen.getByTestId('sections').props.onDismiss as () => void;
    await fireEvent.press(screen.getByRole('button', { name: '2. Contact' }));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 640 }));
    expect(screen.queryByRole('button', { name: '2. Contact' })).toBeNull();
    // A screen reader follows once the sheet has gone.
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => undefined);
    await act(() => {
      dismissed();
    });
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    focus.mockRestore();
    scrollTo.mockRestore();
  });

  it('opens an email in the mail app', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await render(<LegalScreen slug="terms" onBack={jest.fn()} />, { wrapper: wrapper(qc) });
    await fireEvent.press(await screen.findByRole('link', { name: 'Email, legal@bookhushly.com' }));
    expect(openURL).toHaveBeenCalledWith('mailto:legal@bookhushly.com');
    openURL.mockRestore();
  });

  it('a failed load can be tried again, or read on the website', async () => {
    legal.mockResolvedValue(err({ kind: 'network' }));
    await render(<LegalScreen slug="privacy" onBack={jest.fn()} />, { wrapper: wrapper(qc) });
    expect(await screen.findByText('Couldn’t load the policy')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Read it on bookhushly.com' }));
    expect(openBrowserAsync).toHaveBeenCalledWith('https://bookhushly.com/privacy');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(legal).toHaveBeenCalledTimes(2);
  });

  it('blames the connection only when it was the connection', async () => {
    legal.mockResolvedValue(err({ kind: 'network' }));
    await render(<LegalScreen slug="terms" onBack={jest.fn()} />, { wrapper: wrapper(qc) });
    expect(await screen.findByText('Check your connection and try again.')).toBeTruthy();
  });

  it('an answer the app can’t read leads to the website, with no Try again', async () => {
    legal.mockResolvedValue(err({ kind: 'validation' }));
    await render(<LegalScreen slug="terms" onBack={jest.fn()} />, { wrapper: wrapper(qc) });
    await fireEvent.press(await screen.findByRole('button', { name: 'Read it on bookhushly.com' }));
    expect(openBrowserAsync).toHaveBeenCalledWith('https://bookhushly.com/terms');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByText(/connection/)).toBeNull();
  });
});

it('tells emails and phone numbers from an address', () => {
  expect(contactUrl('dpo@bookhushly.com')).toBe('mailto:dpo@bookhushly.com');
  expect(contactUrl('+234 901 234 5678')).toBe('tel:+2349012345678');
  expect(contactUrl('Victoria Island, Lagos, Nigeria')).toBeNull();
});

describe('Help centre', () => {
  const show = async () => {
    const p = { onBack: jest.fn(), onOpenTopic: jest.fn(), onChatWithNora: jest.fn() };
    await render(<HelpScreen {...p} />, { wrapper: wrapper(qc) });
    await screen.findByText('Topics');
    return p;
  };

  it('lists the topics, each opening its page, and offers Nora', async () => {
    const p = await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Booking Services, 2 questions' }));
    expect(p.onOpenTopic).toHaveBeenCalledWith('booking');
    expect(screen.getByRole('button', { name: 'Safety & Trust, 1 question' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Chat with Nora' }));
    expect(p.onChatWithNora).toHaveBeenCalledTimes(1);
  });

  it('typing shows the questions that match, and says when none do', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('help-search'), 'cancel');
    expect(screen.queryByText('Topics')).toBeNull();
    const q = screen.getByRole('button', { name: 'Can I cancel my booking?' });
    expect(screen.queryByText('Yes, policies vary.')).toBeNull();
    await fireEvent.press(q);
    expect(screen.getByText('Yes, policies vary.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('help-search'), 'pizza');
    expect(screen.getByText('No matches')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Chat with Nora' })).toBeTruthy();
  });

  it('a failed load never reads as no topics, and keeps Nora', async () => {
    help.mockResolvedValue(err({ kind: 'unavailable', status: 503 }));
    await render(
      <HelpScreen onBack={jest.fn()} onOpenTopic={jest.fn()} onChatWithNora={jest.fn()} />,
      { wrapper: wrapper(qc) },
    );
    expect(await screen.findByText('Couldn’t load the Help centre')).toBeTruthy();
    expect(screen.getByText('Try again in a moment.')).toBeTruthy();
    expect(screen.queryByTestId('help-search')).toBeNull();
    expect(screen.queryByText('No matches')).toBeNull();
    expect(screen.getByRole('button', { name: 'Chat with Nora' })).toBeTruthy();
  });
});

describe('a help topic', () => {
  const show = (topicId: string) =>
    render(<HelpTopicScreen topicId={topicId} onBack={jest.fn()} onChatWithNora={jest.fn()} />, {
      wrapper: wrapper(qc),
    });

  it('opens and closes an answer under its question', async () => {
    await show('booking');
    const q = await screen.findByRole('button', { name: 'How do I book?', expanded: false });
    await fireEvent.press(q);
    expect(screen.getByText('Pick one and pay.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'How do I book?', expanded: true }));
    expect(screen.queryByText('Pick one and pay.')).toBeNull();
  });

  it('says so when the topic isn’t one of ours', async () => {
    await show('nope');
    expect(await screen.findByText('This topic has moved')).toBeTruthy();
  });
});
