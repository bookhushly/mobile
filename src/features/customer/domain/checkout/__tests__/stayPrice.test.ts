import { apartmentStayPrice } from '../stayPrice';

// The web prices an apartment stay with lib/apartments/pricing-core.js calculateTotalWithRules:
// rule-priced nights when the apartment has rules, else monthly/weekly bundles, else nightly.
const APT = { price_per_night: 65000, price_per_week: 400000, price_per_month: 1500000 };
const rule = (start: string, end: string, price: number) => ({
  start_date: start,
  end_date: end,
  price_per_night: price,
});

describe('apartmentStayPrice', () => {
  it('is nights × nightly for a short stay', () => {
    expect(apartmentStayPrice(APT, [], '2027-01-04', 3)).toBe(195000);
  });

  it('uses the weekly bundle from 7 nights, the rest nightly', () => {
    expect(apartmentStayPrice(APT, [], '2027-01-04', 7)).toBe(400000);
    expect(apartmentStayPrice(APT, [], '2027-01-04', 9)).toBe(400000 + 2 * 65000);
  });

  it('uses the monthly bundle from 30 nights, the rest nightly', () => {
    expect(apartmentStayPrice(APT, [], '2027-01-04', 30)).toBe(1500000);
    expect(apartmentStayPrice(APT, [], '2027-01-04', 33)).toBe(1500000 + 3 * 65000);
  });

  it('skips a bundle the apartment does not offer', () => {
    const nightly = { price_per_night: 65000, price_per_week: null, price_per_month: null };
    expect(apartmentStayPrice(nightly, [], '2027-01-04', 30)).toBe(30 * 65000);
  });

  it('prices each night by the first matching rule when there are rules, with no bundles', () => {
    const rules = [rule('2027-01-05', '2027-01-06', 90000), rule('2027-01-06', '2027-01-20', 1)];
    // Nights of 4, 5, 6 Jan: nightly, rule, first matching rule (inclusive end).
    expect(apartmentStayPrice(APT, rules, '2027-01-04', 3)).toBe(65000 + 90000 + 90000);
    // A rule outside the stay still turns bundles off, as on the web.
    const far = [rule('2027-06-01', '2027-06-30', 90000)];
    expect(apartmentStayPrice(APT, far, '2027-01-04', 7)).toBe(7 * 65000);
  });

  it('walks nights across a month end', () => {
    const rules = [rule('2027-02-01', '2027-02-01', 100000)];
    expect(apartmentStayPrice(APT, rules, '2027-01-31', 2)).toBe(65000 + 100000);
  });

  it('is null without a nightly price or nights', () => {
    const none = { price_per_night: null, price_per_week: null, price_per_month: null };
    expect(apartmentStayPrice(none, [], '2027-01-04', 3)).toBeNull();
    expect(apartmentStayPrice(APT, [], '2027-01-04', 0)).toBeNull();
  });
});
