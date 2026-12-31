// Resized copies of listing photos (web PR 262). The web resizes through Next's optimiser,
// `https://bookhushly.com/_next/image?url=<encoded source>&w=<width>&q=75`, and sends the URL on
// `/api/listings` items and `/api/bookings/mine`. For rows the app reads straight from Supabase,
// `thumbnailUrl` builds the same URL by the same rules as web `lib/images/thumbnail.js` (checked
// against origin/main 44bb775a): only the optimiser's widths, q=75, only its allowlisted https
// hosts, never an SVG or a video. Anything it would refuse stays the original. Pure.

/** Next 16's default imageSizes + deviceSizes; any other `w` answers 400. */
export const ALLOWED_WIDTHS: readonly number[] = [
  32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840,
];
const QUALITY = 75;
/** List rows: 56 pt at up to 3x. */
export const THUMBNAIL_WIDTH = 256;
/** Cards: about half a phone screen wide at 3x. */
export const CARD_IMAGE_WIDTH = 640;

// next.config.js `images.remotePatterns` hosts; `*.` is exactly one subdomain label.
const REMOTE_IMAGE_HOSTS = [
  'res.cloudinary.com',
  '*.supabase.co',
  '*.supabase.in',
  'images.pexels.com',
  'images.unsplash.com',
  'plus.unsplash.com',
  '*.paystack.com',
];

// The API base (BACKEND_STATUS: the apex; `www` 308-redirects).
const ORIGIN = 'https://bookhushly.com';
const NOT_RESIZABLE = /\.(svg|mp4|mov|m4v|webm)$/i;
// Scheme, then an authority without userinfo, then path / query / fragment. No `URL` (Hermes'
// support is partial); a source this doesn't read is left alone, never guessed at.
const HTTP_URL = /^([a-z][a-z0-9+.-]*):\/\/([^/?#@]+)([^?#]*)/i;

type Parts = { scheme: string; host: string; path: string };

function partsOf(url: string): Parts | null {
  const m = HTTP_URL.exec(url);
  if (m === null) return null;
  const host = (m[2] ?? '').replace(/:\d+$/, '').toLowerCase();
  return host === '' ? null : { scheme: (m[1] ?? '').toLowerCase(), host, path: m[3] ?? '' };
}

function hostAllowed(host: string): boolean {
  return REMOTE_IMAGE_HOSTS.some((pattern) => {
    if (!pattern.startsWith('*.')) return host === pattern;
    const suffix = pattern.slice(1);
    if (!host.endsWith(suffix)) return false;
    const label = host.slice(0, -suffix.length);
    return label !== '' && !label.includes('.');
  });
}

/** The smallest allowed width that is at least `width` (the largest if none is). */
export function snapWidth(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return THUMBNAIL_WIDTH;
  return (
    ALLOWED_WIDTHS.find((w) => w >= width) ?? ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1] ?? width
  );
}

/**
 * `src` resized to `width` (snapped up). A source the optimiser would refuse comes back unchanged,
 * so there is always something to load; a missing one is null.
 */
export function thumbnailUrl(
  src: string | null | undefined,
  width: number = THUMBNAIL_WIDTH,
): string | null {
  if (typeof src !== 'string' || src.trim() === '') return null;
  const p = partsOf(src);
  // The server's own thumbnail (the wallet's photos): the same picture at the width asked for.
  if (p?.scheme === 'https' && p.host === 'bookhushly.com' && p.path === '/_next/image')
    return src.replace(/([?&]w=)\d+/, `$1${String(snapWidth(width))}`);
  if (p === null || p.scheme !== 'https' || !hostAllowed(p.host)) return src;
  if (NOT_RESIZABLE.test(p.path)) return src;
  return `${ORIGIN}/_next/image?url=${encodeURIComponent(src)}&w=${String(snapWidth(width))}&q=${String(QUALITY)}`;
}

/**
 * A server-sent `thumbnail_url` / `card_image_url`, kept only when it is the apex optimiser or an
 * https URL on the original image's own host (the server hands an unresizable original back
 * as is). Anything else is null: the caller falls back to the original.
 */
export function serverThumb(
  candidate: string | null | undefined,
  original: string | null,
): string | null {
  if (typeof candidate !== 'string' || original === null) return null;
  const c = partsOf(candidate);
  if (c === null || c.scheme !== 'https') return null;
  if (c.host === 'bookhushly.com' && c.path === '/_next/image' && candidate.includes('?'))
    return candidate;
  const o = partsOf(original);
  return o !== null && o.scheme === 'https' && o.host === c.host ? candidate : null;
}
