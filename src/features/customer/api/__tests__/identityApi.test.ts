import { isVerified, verifyIdentity } from '../identityApi';
import { getTopup, startTopup } from '../balanceApi';
import type { RequestOptions } from '@/shared/api/client';
import { ok, type Result } from '@/shared/lib/result';
import type { ApiError } from '@/shared/lib/errors';

function client(body: unknown) {
  const asked: { path: string; options: RequestOptions<unknown> }[] = [];
  return {
    asked,
    request: <T>(path: string, options: RequestOptions<T>): Promise<Result<T, ApiError>> => {
      asked.push({ path, options: options });
      return Promise.resolve(ok(options.schema.parse(body)));
    },
  };
}
const FORM = {
  first_name: 'Ada',
  last_name: 'Obi',
  nin: '12345678901',
  date_of_birth: '1994-03-14',
  phone: '08012345678',
  address: '12 Sample Street',
  city: 'Ikeja',
  state: 'Lagos',
};

it('checks a NIN once, never by itself again: each try is counted', async () => {
  const c = client({ status: 'verified' });
  expect(await verifyIdentity(c, FORM)).toEqual(ok(true));
  expect(c.asked[0]).toMatchObject({
    path: '/api/customer/kyc',
    options: { method: 'POST', body: FORM },
  });
  expect(c.asked[0]?.options.idempotent).toBeUndefined();
});

it('is verified only when the record says so', async () => {
  expect(await isVerified(client({ kyc: { status: 'verified' } }))).toEqual(ok(true));
  expect(await isVerified(client({ kyc: { status: 'rejected' } }))).toEqual(ok(false));
  expect(await isVerified(client({ kyc: null }))).toEqual(ok(false));
});

it('starts a top-up that comes back to the app, and asks about one', async () => {
  const topup = { id: 'a/b', amount: 20000, method: 'card', status: 'pending' };
  const c = client({ data: { ...topup, checkout_url: null } });
  await startTopup(c, { amount: 20000, method: 'card', key: 'k' });
  await getTopup(c, 'a/b');
  expect(c.asked[0]).toMatchObject({
    path: '/api/wallet/topups',
    options: {
      method: 'POST',
      body: { amount: 20000, method: 'card', idempotency_key: 'k', return_to: 'app' },
    },
  });
  expect(c.asked[1]?.path).toBe('/api/wallet/topups/a%2Fb');
});
