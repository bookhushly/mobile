import { fetchEventJoinLink } from '@/features/customer/api/eventJoinApi';
import { eventJoinBody } from '@/features/customer/schemas/eventJoin';

import { fakeRequester } from './fakeRequester';

const body = (listing: unknown) => ({
  booking: {
    id: 'b1',
    customer_email: 'me@example.com',
    contact_phone: '+2348000000000',
    listing,
    vendor_name: 'Organiser',
  },
});

it('GETs the encoded booking path with Bearer, never idempotent', async () => {
  const { client, calls } = fakeRequester({ body: body(null) });
  await fetchEventJoinLink(client, 'b/1');
  expect(calls[0]?.path).toBe('/api/bookings/event/b%2F1');
  expect(calls[0]?.opts.schema).toBe(eventJoinBody);
  expect(calls[0]?.opts.auth ?? true).toBe(true);
  expect(calls[0]?.opts.method ?? 'GET').toBe('GET');
  expect('idempotent' in (calls[0]?.opts ?? {})).toBe(false);
});

it('keeps only the https join link: the column, else the old category_data key', async () => {
  const a = await fetchEventJoinLink(
    fakeRequester({ body: body({ id: 'l1', stream_url: 'https://zoom.us/j/1' }) }).client,
    'b1',
  );
  expect(a).toEqual({ ok: true, value: 'https://zoom.us/j/1' });
  const b = await fetchEventJoinLink(
    fakeRequester({
      body: body({ id: 'l1', category_data: { stream_url: 'https://meet.google.com/x' } }),
    }).client,
    'b1',
  );
  expect(b).toEqual({ ok: true, value: 'https://meet.google.com/x' });
});

it('no link for this caller (stripped), an http link, or no listing: null, never an error', async () => {
  for (const listing of [
    { id: 'l1', category_data: {} },
    { id: 'l1', stream_url: 'http://zoom.us/j/1' },
    null,
    'odd',
  ]) {
    const r = await fetchEventJoinLink(fakeRequester({ body: body(listing) }).client, 'b1');
    expect(r).toEqual({ ok: true, value: null });
  }
});

it('passes a failure through (a transient one is never "no link")', async () => {
  const r = await fetchEventJoinLink(fakeRequester({ error: { kind: 'network' } }).client, 'b1');
  expect(r).toEqual({ ok: false, error: { kind: 'network' } });
});
