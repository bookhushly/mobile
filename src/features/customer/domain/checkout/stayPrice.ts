// Select's estimate of an apartment stay, priced the way the web prices it (web
// lib/apartments/pricing-core.js calculateTotalWithRules, used for the charge on web main):
// with any date rule, each night at the first rule covering it, else nightly; with no rules, monthly
// bundles from 30 nights, else weekly bundles from 7, the remaining nights nightly. Display only:
// the server recomputes, and the vendor's automatic discount isn't readable here.

type Priced = {
  price_per_night: number | null;
  price_per_week: number | null;
  price_per_month: number | null;
};
type Rule = { start_date: string | null; end_date: string | null; price_per_night: number | null };

const positive = (n: number | null): n is number => n !== null && Number.isFinite(n) && n > 0;

/** `YYYY-MM-DD` plus `days`, walked in UTC as the web does. */
function addDays(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function bundled(nights: number, size: number, bundle: number, nightly: number): number {
  return Math.floor(nights / size) * bundle + (nights % size) * nightly;
}

/** The stay's price before extras, deposit and promo; null without a nightly price or nights. */
export function apartmentStayPrice(
  apt: Priced,
  rules: readonly Rule[],
  checkIn: string,
  nights: number,
): number | null {
  const nightly = apt.price_per_night;
  if (!positive(nightly) || nights <= 0) return null;
  if (rules.length > 0) {
    let total = 0;
    for (let i = 0; i < nights; i++) {
      const night = addDays(checkIn, i);
      const rule = rules.find(
        (r) =>
          r.start_date !== null &&
          r.end_date !== null &&
          r.start_date <= night &&
          r.end_date >= night,
      );
      total += rule !== undefined && rule.price_per_night !== null ? rule.price_per_night : nightly;
    }
    return total;
  }
  if (positive(apt.price_per_month) && nights >= 30)
    return bundled(nights, 30, apt.price_per_month, nightly);
  if (positive(apt.price_per_week) && nights >= 7)
    return bundled(nights, 7, apt.price_per_week, nightly);
  return nights * nightly;
}
