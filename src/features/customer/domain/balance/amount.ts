// Naira typed into a box: read, and written back with commas. As on the website
// (`lib/wallet/amount.js`).

/** "1,234.5" as it is typed: commas put in, two decimals at most, anything else dropped. */
export function tidyAmount(text: string): string {
  const [whole = '', ...rest] = text.replace(/[^\d.]/g, '').split('.');
  if (whole === '' && rest.length === 0) return '';
  const naira = whole.replace(/^0+(?=\d)/, '') || '0';
  const commas = naira.replace(/\B(?=(\d{3})+$)/g, ',');
  return rest.length > 0 ? `${commas}.${rest.join('').slice(0, 2)}` : commas;
}

/** In naira, or null when there is no number yet. */
export function readAmount(text: string): number | null {
  const plain = text.replace(/[^\d.]/g, '');
  return /\d/.test(plain) ? Number(plain) : null;
}

/** An amount from the server, as it would be typed. */
export function amountText(amount: number): string {
  const kobo = Math.round(amount * 100);
  return tidyAmount(kobo % 100 === 0 ? String(kobo / 100) : (kobo / 100).toFixed(2));
}

/** The same words with every amount covered, for when the balance is hidden. */
export const coverAmounts = (words: string): string =>
  words.replace(/₦\d[\d,]*(?:\.\d+)?/g, '₦••••••');
