import {
  ALLOWED_WIDTHS,
  CARD_IMAGE_WIDTH,
  THUMBNAIL_WIDTH,
  serverThumb,
  snapWidth,
  thumbnailUrl,
} from '@/features/customer/domain/thumbnail';

const SUPA = 'https://abc.supabase.co/storage/v1/object/public/listings/h1.jpg';
const enc = encodeURIComponent;

// The same rules as web lib/images/thumbnail.js (origin/main 44bb775a).
describe('thumbnailUrl', () => {
  it('builds the web optimiser URL at q=75 on the apex', () => {
    expect(thumbnailUrl(SUPA, THUMBNAIL_WIDTH)).toBe(
      `https://bookhushly.com/_next/image?url=${enc(SUPA)}&w=256&q=75`,
    );
    expect(thumbnailUrl(SUPA, CARD_IMAGE_WIDTH)).toBe(
      `https://bookhushly.com/_next/image?url=${enc(SUPA)}&w=640&q=75`,
    );
  });

  it('defaults to the row width', () => {
    expect(thumbnailUrl(SUPA)).toContain('&w=256&');
  });

  it('snaps up to an allowed width', () => {
    expect(thumbnailUrl(SUPA, 300)).toContain('&w=384&');
    expect(snapWidth(1)).toBe(32);
    expect(snapWidth(5000)).toBe(3840);
    expect(snapWidth(0)).toBe(256);
    expect(snapWidth(Number.NaN)).toBe(256);
    expect(ALLOWED_WIDTHS).not.toContain(16);
  });

  it.each([
    'https://res.cloudinary.com/x/image/upload/a.jpg',
    'https://xyz.supabase.in/a.png',
    'https://images.pexels.com/photos/1/a.jpeg',
    'https://images.unsplash.com/photo-1',
    'https://plus.unsplash.com/premium-1',
    'https://assets.paystack.com/a.png',
    'https://ABC.Supabase.CO/a.jpg',
  ])('resizes an allowlisted host: %s', (src) => {
    expect(thumbnailUrl(src)).toBe(`https://bookhushly.com/_next/image?url=${enc(src)}&w=256&q=75`);
  });

  it.each([
    'http://abc.supabase.co/a.jpg', // not https
    'https://cdn.test/a.jpg', // not allowlisted
    'https://supabase.co/a.jpg', // `*.` needs a label
    'https://a.b.supabase.co/a.jpg', // exactly one label
    'https://evilsupabase.co/a.jpg',
    'https://abc.supabase.co/a.svg', // SVG is off
    'https://abc.supabase.co/a.MP4', // a video is not an image
    'https://abc.supabase.co/a.webm',
    'https://user@abc.supabase.co/a.jpg', // userinfo: never guessed at
    'not a url',
  ])('returns the original when the optimiser would refuse it: %s', (src) => {
    expect(thumbnailUrl(src)).toBe(src);
  });

  it('is null for a missing or blank source', () => {
    expect(thumbnailUrl(null)).toBeNull();
    expect(thumbnailUrl(undefined)).toBeNull();
    expect(thumbnailUrl('  ')).toBeNull();
  });
});

describe('serverThumb', () => {
  const resized = `https://bookhushly.com/_next/image?url=${enc(SUPA)}&w=640&q=75`;

  it('keeps the apex optimiser URL', () => {
    expect(serverThumb(resized, SUPA)).toBe(resized);
  });

  it('keeps an unresized copy on the original image host', () => {
    const other = 'https://cdn.test/a.jpg';
    expect(serverThumb(other, 'https://cdn.test/b.jpg')).toBe(other);
  });

  it.each([
    `https://www.bookhushly.com/_next/image?url=${enc(SUPA)}&w=640&q=75`, // www drops nothing here, but isn't the apex
    `http://bookhushly.com/_next/image?url=${enc(SUPA)}&w=640&q=75`,
    'https://bookhushly.com/other?url=x',
    'https://bookhushly.com.evil.test/_next/image?url=x',
    'https://evil.test/a.jpg', // not the original host
    'data:image/png;base64,AAAA',
    '',
  ])('refuses anything else: %s', (candidate) => {
    expect(serverThumb(candidate, SUPA)).toBeNull();
  });

  it('is null when the server sent none, or there is no original to compare hosts with', () => {
    expect(serverThumb(null, SUPA)).toBeNull();
    expect(serverThumb(undefined, SUPA)).toBeNull();
    expect(serverThumb('https://cdn.test/a.jpg', null)).toBeNull();
  });
});

it('gives the server’s own thumbnail at the width asked for', () => {
  const sent =
    'https://bookhushly.com/_next/image?url=https%3A%2F%2Fa.supabase.co%2Fx.jpg&w=256&q=75';
  expect(thumbnailUrl(sent, 1200)).toBe(sent.replace('w=256', 'w=1200'));
});
