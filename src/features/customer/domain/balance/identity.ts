import { codeOf } from '@/features/customer/domain/balance/withdraw';
import type { ApiError } from '@/shared/lib/errors';
import { isIsoDate, lagosToday } from '@/shared/lib/lagosDay';

// The one check of who they are, against their NIN. Same rules and words as the website
// (`lib/wallet/identity-view.js`); the server checks all of it again.

/** As typed. `date_of_birth` is DD/MM/YYYY here and YYYY-MM-DD when it is sent. */
export type IdentityForm = {
  first_name: string;
  last_name: string;
  nin: string;
  date_of_birth: string;
  phone: string;
  address: string;
  city: string;
  state: string;
};
export type IdentityField = keyof IdentityForm;
export const EMPTY_IDENTITY: IdentityForm = {
  first_name: '',
  last_name: '',
  nin: '',
  date_of_birth: '',
  phone: '',
  address: '',
  city: '',
  state: '',
};

const NEEDED: Record<IdentityField, string> = {
  first_name: 'Enter your first name',
  last_name: 'Enter your last name',
  nin: 'Enter the 11 digits of your NIN',
  date_of_birth: 'Enter your date of birth as day, month, year',
  phone: 'Enter your phone number',
  address: 'Enter your home address',
  city: 'Enter your city',
  state: 'Choose your state',
};
const FIELDS = [
  'first_name',
  'last_name',
  'nin',
  'date_of_birth',
  'phone',
  'address',
  'city',
  'state',
] as const satisfies readonly IdentityField[];

/** "14031994" as it is typed: "14/03/1994". */
export function tidyDate(text: string): string {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter((part) => part !== '').join('/');
}

/** YYYY-MM-DD, or null when it isn't a day that has been. */
function readDate(text: string, nowMs: number): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (m === null) return null;
  const iso = `${m[3] ?? ''}-${m[2] ?? ''}-${m[1] ?? ''}`;
  return isIsoDate(iso) && iso >= '1900-01-01' && iso < lagosToday(nowMs) ? iso : null;
}

// Letters with their accents; hyphens, apostrophes and full stops between them.
const NAME = /^[\p{L}\p{M}\s.'’‘-]+$/u;

/** What to send, or what each field that isn't right needs. */
export function readIdentity(
  form: IdentityForm,
  nowMs: number,
):
  { ok: true; value: IdentityForm } | { ok: false; wrong: Partial<Record<IdentityField, string>> } {
  const value = { ...form };
  const wrong: Partial<Record<IdentityField, string>> = {};
  for (const field of FIELDS) {
    value[field] = form[field].trim();
    if (value[field] === '') wrong[field] = NEEDED[field];
  }
  for (const field of ['first_name', 'last_name'] as const)
    if (value[field] !== '' && !NAME.test(value[field]))
      wrong[field] = 'Use letters only, as on your NIN';
  if (!/^\d{11}$/.test(value.nin)) wrong.nin = NEEDED.nin;
  const born = readDate(value.date_of_birth, nowMs);
  if (born === null) wrong.date_of_birth = NEEDED.date_of_birth;
  else value.date_of_birth = born;
  return Object.keys(wrong).length === 0 ? { ok: true, value } : { ok: false, wrong };
}

export type IdentityAnswer = {
  /** `look`: no clear answer, so ask whether they are verified now. */
  kind: 'wrong' | 'stop' | 'signed_out' | 'look';
  heading: string;
  line: string;
};

function saidBy(e: ApiError): string | null {
  const body = 'body' in e ? e.body : undefined;
  return typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
    ? body.error
    : null;
}

/** What the form says when it wasn't confirmed. Not checked is never called not accepted. */
export function identityAnswer(e: ApiError): IdentityAnswer {
  if (e.kind === 'auth')
    return {
      kind: 'signed_out',
      heading: 'You’re signed out',
      line: 'Sign in again to confirm it’s you.',
    };
  if (e.kind === 'rateLimited')
    return {
      kind: 'stop',
      heading: 'That’s too many tries for now',
      line: 'Try again tomorrow, or contact us.',
    };
  switch (codeOf(e)) {
    case 'bad_request':
      return {
        kind: 'wrong',
        heading: saidBy(e) ?? 'Check your details',
        line: 'Then try again.',
      };
    case 'details_mismatch':
      return {
        kind: 'wrong',
        heading: 'These details don’t match your NIN',
        line: 'Check your name, date of birth and NIN, then try again.',
      };
    case 'not_accepted':
      return {
        kind: 'stop',
        heading: 'We can’t accept these details',
        line: 'Contact us and a person will help you.',
      };
    case 'try_later':
      return {
        kind: 'wrong',
        heading: 'We can’t check your NIN right now',
        line: 'Nothing is wrong with your details. Try again in a few minutes.',
      };
    case null:
    default:
      return {
        kind: 'look',
        heading: 'We didn’t get an answer',
        line: 'Check your connection, then try again.',
      };
  }
}
