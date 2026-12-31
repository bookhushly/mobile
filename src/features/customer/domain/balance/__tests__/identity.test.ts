import {
  EMPTY_IDENTITY,
  identityAnswer,
  readIdentity,
  tidyDate,
  type IdentityForm,
} from '@/features/customer/domain/balance/identity';
import { errorFromResponse } from '@/shared/lib/errors';

const NOW = Date.parse('2026-12-31T13:20:00Z');
const FORM: IdentityForm = {
  first_name: ' Adé-Ola ',
  last_name: 'Obi',
  nin: '12345678901',
  date_of_birth: '14/03/1994',
  phone: '0801 234 5678',
  address: '12 Sample Street',
  city: 'Lagos',
  state: 'Lagos',
};
const answered = (status: number, code: string, error = 'Said by the server.') =>
  identityAnswer(errorFromResponse(status, { code, error }, { get: () => null }));

it('puts the strokes in a date as it is typed, and lets them be deleted', () => {
  expect(tidyDate('14')).toBe('14');
  expect(tidyDate('140')).toBe('14/0');
  expect(tidyDate('14031994')).toBe('14/03/1994');
  expect(tidyDate('14/03/19945')).toBe('14/03/1994');
  expect(tidyDate('14/')).toBe('14');
});

it('sends what the server reads', () => {
  expect(readIdentity(FORM, NOW)).toEqual({
    ok: true,
    value: { ...FORM, first_name: 'Adé-Ola', date_of_birth: '1994-03-14' },
  });
});

it('says what each empty or wrong field needs', () => {
  const empty = readIdentity(EMPTY_IDENTITY, NOW);
  expect(empty.ok ? [] : Object.keys(empty.wrong).sort()).toEqual(
    Object.keys(EMPTY_IDENTITY).sort(),
  );
  const wrong = (over: Partial<IdentityForm>) => {
    const r = readIdentity({ ...FORM, ...over }, NOW);
    return r.ok ? null : r.wrong;
  };
  expect(wrong({ nin: '123' })).toEqual({ nin: 'Enter the 11 digits of your NIN' });
  expect(wrong({ first_name: 'Ada2' })).toEqual({
    first_name: 'Use letters only, as on your NIN',
  });
  expect(wrong({ date_of_birth: '31/02/1994' })).toHaveProperty('date_of_birth');
  expect(wrong({ date_of_birth: '14/03/2027' })).toHaveProperty('date_of_birth');
  expect(wrong({ date_of_birth: '14/03/94' })).toHaveProperty('date_of_birth');
});

it('knows a mismatch from not being accepted from not having checked', () => {
  expect(answered(409, 'details_mismatch')).toMatchObject({ kind: 'wrong' });
  expect(answered(409, 'not_accepted')).toMatchObject({ kind: 'stop' });
  expect(answered(429, 'rate_limited')).toMatchObject({ kind: 'stop' });
  expect(answered(401, 'unauthorized')).toMatchObject({ kind: 'signed_out' });
  expect(answered(400, 'bad_request', 'Enter your name in letters')).toMatchObject({
    kind: 'wrong',
    heading: 'Enter your name in letters',
  });
  expect(answered(503, 'try_later')).toMatchObject({
    kind: 'wrong',
    line: 'Nothing is wrong with your details. Try again in a few minutes.',
  });
  expect(answered(503, 'server_error').kind).toBe('look');
  expect(identityAnswer({ kind: 'timeout' }).kind).toBe('look');
});
