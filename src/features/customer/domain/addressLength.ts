// The one typed minimum in the request forms (car rental, logistics, security): an address of a
// few characters. Continue stays off below it, so the field counts down to it out loud
// (ui/addressWords.ts); an empty field stays quiet, the placeholder already asks for it.

export const MIN_ADDRESS = 3;

export const addressLongEnough = (address: string) => address.trim().length >= MIN_ADDRESS;

/** Characters still needed; 0 when the field is empty or already long enough. */
export function addressShortBy(address: string): number {
  const typed = address.trim().length;
  return typed === 0 ? 0 : Math.max(MIN_ADDRESS - typed, 0);
}
