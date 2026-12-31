import type { Activity } from '@/features/customer/schemas/balance';
import { formatNaira } from '@/shared/lib/formatNaira';
import { daysBetween, lagosClock12, lagosToday, MONTHS_LONG } from '@/shared/lib/lagosDay';

// How one thing that happened to the wallet reads. Same words as the website (`lib/wallet/view.js`).

const dayMonth = (at: number, short = false): string => {
  const [, month, day] = lagosToday(at).split('-').map(Number);
  const name = MONTHS_LONG[(month ?? 1) - 1] ?? '';
  return `${String(day)} ${short ? name.slice(0, 3) : name}`;
};
const clockAt = (at: number): string => lagosClock12(new Date(at).toISOString());
const isToday = (at: number, now: number): boolean => lagosToday(at) === lagosToday(now);

/** "2:10 pm today": how old a balance on screen is. */
export const asOf = (at: number, now: number): string =>
  `${clockAt(at)} ${isToday(at, now) ? 'today' : `on ${dayMonth(at)}`}`;

/** "Today, 2:14 pm", or null for a step that hasn't happened. */
export function stepTime(iso: string | null, now: number): string | null {
  const at = iso === null ? NaN : Date.parse(iso);
  return Number.isFinite(at)
    ? `${isToday(at, now) ? 'Today' : dayMonth(at)}, ${clockAt(at)}`
    : null;
}

/** "2:14 pm" for today, else "3 Dec". */
export const shortWhen = (at: number, now: number): string =>
  isToday(at, now) ? clockAt(at) : dayMonth(at, true);

function dayName(iso: string, now: number): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const day = lagosToday(at);
  const today = lagosToday(now);
  const ago = daysBetween(day, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  const year = day.slice(0, 4);
  return `${dayMonth(at, true)}${year === today.slice(0, 4) ? '' : ` ${year}`}`;
}

const STATUS_WORDS: Partial<Record<string, ReadonlyMap<string, string>>> = {
  withdrawal: new Map([
    ['done', 'Sent'],
    ['on_its_way', 'On its way'],
    ['checking', 'Checking'],
    ['partly_sent', 'Part of it sent'],
    ['sent_back', 'Sent back'],
  ]),
  added: new Map([
    ['on_its_way', 'Confirming'],
    ['on_hold', 'On hold'],
    ['problem', 'We’re looking into it'],
  ]),
};
const statusWord = ({ kind, status }: Activity): string | null =>
  (kind === 'withdrawal' || kind === 'added' ? STATUS_WORDS[kind]?.get(status) : undefined) ?? null;

/** `waiting`: not theirs to use yet, or on hold. `back`: it left and returned. */
export type EntryTone = 'in' | 'out' | 'waiting' | 'back';

function toneOf({ kind, status, amount }: Activity): EntryTone {
  if (status === 'sent_back') return 'back';
  if (kind === 'added' && status !== 'done') return 'waiting';
  return amount < 0 ? 'out' : 'in';
}

export type EntryWords = { title: string; amount: string; tone: EntryTone; status: string | null };

export function entryWords(entry: Activity): EntryWords {
  const size = formatNaira(Math.abs(entry.amount));
  const tone = toneOf(entry);
  return {
    title: entry.title,
    amount: tone === 'in' ? `+${size}` : tone === 'out' ? `−${size}` : size,
    tone,
    status: statusWord(entry) ?? (entry.status === 'done' ? 'Done' : null),
  };
}

/** The line under a row's title: what happened, then the day. */
export function rowWords(entry: Activity, now: number): EntryWords & { line: string } {
  const what = statusWord(entry) ?? entry.detail;
  const line = [what, dayName(entry.created_at, now)].filter((w) => w !== null && w !== '');
  return { ...entryWords(entry), line: line.join(' · ') };
}

const CARD_USED = /^(?:Your|By) card(?: ••••(\d{4}))?$/;

function lettersOf(bank: string): string {
  const [first, second] = bank.match(/[A-Za-z0-9À-ɏḀ-ỿ]+/g) ?? [];
  if (first === undefined) return '₦';
  return (
    second === undefined ? first.slice(0, 2) : first.charAt(0) + second.charAt(0)
  ).toUpperCase();
}

/** What stands in front of a row. `card`: its last four digits, or "" when not known. */
export type EntryPicture = { photo: string } | { card: string } | { letters: string };

export function pictureFor({ kind, title, detail, photo_url: photo }: Activity): EntryPicture {
  // An organiser can save anything as a picture: only a real https address is loaded.
  if (photo !== null && /^https:\/\/[^/\s?#]+\.[^/\s?#]+/i.test(photo)) return { photo };
  const card = CARD_USED.exec(
    (kind === 'added' ? detail : kind === 'withdrawal' ? title : null) ?? '',
  );
  if (card !== null) return { card: card[1] ?? '' };
  const bank = kind === 'withdrawal' ? /^(.+?) ••••\d{4}/.exec(title)?.[1] : undefined;
  return { letters: bank === undefined ? '₦' : lettersOf(bank) };
}
