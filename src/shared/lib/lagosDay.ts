// Hotels have no timezone column; the check-in RPC uses Africa/Lagos (WAT, UTC+1, no DST).
const LAGOS_OFFSET_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar date, `YYYY-MM-DD`. */
export type IsoDate = string;

function parts(d: IsoDate): [number, number, number] {
  const m = ISO_RE.exec(d);
  if (m === null) throw new RangeError(`Not a YYYY-MM-DD date: ${d}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function utcMs(d: IsoDate): number {
  const [y, m, day] = parts(d);
  return Date.UTC(y, m - 1, day);
}

export function isIsoDate(s: string): boolean {
  if (!ISO_RE.test(s)) return false;
  return new Date(utcMs(s)).toISOString().slice(0, 10) === s;
}

export function lagosToday(nowMs: number): IsoDate {
  return new Date(nowMs + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS);
}

export function shortDate(d: IsoDate): string {
  const [, m, day] = parts(d);
  return `${WEEKDAYS[new Date(utcMs(d)).getUTCDay()] ?? ''} ${String(day)} ${MONTHS[m - 1] ?? ''}`;
}

export const weekdayLong = (d: IsoDate): string =>
  WEEKDAYS_LONG[new Date(utcMs(d)).getUTCDay()] ?? '';

export function longDate(d: IsoDate): string {
  const [, m, day] = parts(d);
  return `${weekdayLong(d)} ${String(day)} ${MONTHS_LONG[m - 1] ?? ''}`;
}

export function stayRange(from: IsoDate, to: IsoDate): string {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  if (fy === ty && fm === tm) return `${String(fd)}–${String(td)} ${MONTHS[tm - 1] ?? ''}`;
  return `${String(fd)} ${MONTHS[fm - 1] ?? ''} – ${String(td)} ${MONTHS[tm - 1] ?? ''}`;
}

export function lagosTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + LAGOS_OFFSET_MS);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Customer-facing clock: hour 0–23 → "7:42 pm" (with seconds: "7:42:07 pm"). */
export function hour12(h: number, minutes: string, seconds?: string): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const rest = seconds === undefined ? minutes : `${minutes}:${seconds}`;
  return `${String(h12)}:${rest} ${h < 12 ? 'am' : 'pm'}`;
}

function lagosParts(ms: number): { h: number; m: string; s: string } {
  const d = new Date(ms + LAGOS_OFFSET_MS);
  const two = (n: number) => String(n).padStart(2, '0');
  return { h: d.getUTCHours(), m: two(d.getUTCMinutes()), s: two(d.getUTCSeconds()) };
}

/** "7:42 pm": an instant as the 12-hour Lagos clock (customer screens); '' if unreadable. */
export function lagosClock12(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const p = lagosParts(ms);
  return hour12(p.h, p.m);
}

/** "7:42:07 pm": a server instant (epoch ms) as the 12-hour Lagos clock; '' if unreadable. */
export function lagosSeconds12(ms: number): string {
  if (!Number.isFinite(ms)) return '';
  const p = lagosParts(ms);
  return hour12(p.h, p.m, p.s);
}

/** lagosWhen in 12-hour time: "at 7:42 pm", or "on Sat 10 Oct at 7:42 pm". */
export function lagosWhen12(iso: string, today: IsoDate): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const day = lagosToday(ms);
  const time = lagosClock12(iso);
  return day === today ? `at ${time}` : `on ${shortDate(day)} at ${time}`;
}

/** "at 10:42" for an instant on `today` (Lagos), else "on Sat 10 Oct at 10:42"; '' if unreadable. */
export function lagosWhen(iso: string, today: IsoDate): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const day = lagosToday(ms);
  const time = lagosTime(iso);
  return day === today ? `at ${time}` : `on ${shortDate(day)} at ${time}`;
}

/** The parts of a date tile: { month: 'Oct', day: '18', weekday: 'Sun' }. */
export function dayParts(d: IsoDate): { month: string; day: string; weekday: string } {
  const [, m, day] = parts(d);
  return {
    month: MONTHS[m - 1] ?? '',
    day: String(day),
    weekday: WEEKDAYS[new Date(utcMs(d)).getUTCDay()] ?? '',
  };
}
