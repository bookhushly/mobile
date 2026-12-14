import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ActionState } from '@/features/customer/hooks/actionState';
import type { ShareDone } from '@/features/customer/hooks/useTicketShares';
import { ShareTicketSheet } from '@/features/customer/ui/ShareTicketSheet';

const noop = () => undefined;

function sheet(
  state: ActionState<ShareDone>,
  p: Partial<Parameters<typeof ShareTicketSheet>[0]> = {},
) {
  return (
    <ShareTicketSheet
      visible
      ticketLabel="Ticket 2 · VIP"
      title="Afrobeats night"
      when="Tue 20 Oct · 7:00 pm"
      ownEmails={['me@example.com']}
      state={state}
      unsettled={null}
      onSend={noop}
      onRecheck={noop}
      onReset={noop}
      onClose={noop}
      {...p}
    />
  );
}

describe('ShareTicketSheet', () => {
  it('refuses the user’s own email before any call', async () => {
    const onSend = jest.fn();
    await render(sheet({ kind: 'idle' }, { onSend }));
    await fireEvent.changeText(screen.getByTestId('share-email'), ' ME@example.com ');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/your own email/)).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('reviews "Send this ticket to email?" then sends the normalised address', async () => {
    const onSend = jest.fn();
    await render(sheet({ kind: 'idle' }, { onSend }));
    await fireEvent.changeText(screen.getByTestId('share-email'), ' Friend@Example.com ');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Send this ticket to friend@example.com?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith('friend@example.com');
  });

  it('a lost answer opens on Check again and never offers Send', async () => {
    const onRecheck = jest.fn();
    await render(
      sheet({ kind: 'idle' }, { unsettled: { email: 'friend@example.com' }, onRecheck }),
    );
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(onRecheck).toHaveBeenCalledTimes(1);
  });

  it('a 429 is not a refusal', async () => {
    await render(
      sheet({ kind: 'rateLimited', retryAfterSec: 5 }, { unsettled: { email: 'a@b.co' } }),
    );
    expect(screen.getByText('Too many tries. Wait a moment, then try again.')).toBeTruthy();
  });

  it('closing time refusal uses the cutoff copy', async () => {
    await render(
      sheet({ kind: 'refused', reason: 'sharingClosed' }, { unsettled: { email: 'a@b.co' } }),
    );
    expect(screen.getByText('Sending closes 2 hours before the event')).toBeTruthy();
  });

  it('after the send, says it is waiting for the friend to accept', async () => {
    await render(sheet({ kind: 'done', value: { toEmail: 'friend@example.com' } }));
    expect(screen.getByText('Sent — waiting for friend@example.com to accept')).toBeTruthy();
    expect(screen.queryByText('Ticket sent')).toBeNull();
  });

  it('with no address from the server, waits for "your friend"', async () => {
    await render(sheet({ kind: 'done', value: { toEmail: '' } }));
    expect(screen.getByText('Sent — waiting for your friend to accept')).toBeTruthy();
  });

  it('a send that was accepted reads as sent, never as waiting', async () => {
    await render(
      sheet({ kind: 'done', value: { toEmail: 'friend@example.com', ended: 'accepted' } }),
    );
    expect(screen.getByText('Sent to friend@example.com')).toBeTruthy();
    expect(screen.queryByText(/waiting/i)).toBeNull();
  });

  it('a send that was not taken says the ticket is still theirs and offers Send again', async () => {
    await render(
      sheet({ kind: 'done', value: { toEmail: 'friend@example.com', ended: 'notTaken' } }),
    );
    expect(screen.getByText(/still yours/)).toBeTruthy();
    expect(screen.queryByText(/waiting/i)).toBeNull();
    expect(screen.getByText('Send again')).toBeTruthy();
  });

  it('Send again goes back to the review of the same address', async () => {
    const onReset = jest.fn();
    const done: ActionState<ShareDone> = {
      kind: 'done',
      value: { toEmail: 'friend@example.com', ended: 'notTaken' },
    };
    const view = await render(sheet(done, { onReset }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send again' }));
    expect(onReset).toHaveBeenCalledTimes(1);
    // The parent resets the action to idle; the sheet then shows the review for that address.
    await view.rerender(sheet({ kind: 'idle' }, { onReset }));
    expect(screen.getByText('Send this ticket to friend@example.com?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });
});
