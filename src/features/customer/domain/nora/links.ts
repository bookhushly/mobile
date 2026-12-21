// Links in Nora's and agents' replies. Only https links to bookhushly.com (or a subdomain) are
// tappable, so a reply can never put a trusted-looking label over another destination. Any other
// link is plain, non-tappable text showing the real URL; a markdown link to elsewhere reads
// `label (url)`. No other markdown is rendered.

export type Segment = { type: 'text'; text: string } | { type: 'link'; text: string; url: string };

const MD_LINK = /\[([^\]\n]{1,200})\]\(([^)\s]{1,2000})\)/g;
const BARE = /https:\/\/[^\s<>()[\]]+/gi;
// https, then exactly bookhushly.com or a subdomain of it, then an optional path: no
// credentials, no port.
const SAFE = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*bookhushly\.com(?:[/?#][^\s@]*)?$/i;
const TRAILING = /[.,;:!?'"”’]+$/;

export function isSafeLink(url: string): boolean {
  return SAFE.test(url);
}

function push(out: Segment[], s: Segment) {
  const prev = out[out.length - 1];
  if (s.type === 'text') {
    if (s.text === '') return;
    if (prev?.type === 'text') {
      out[out.length - 1] = { type: 'text', text: prev.text + s.text };
      return;
    }
  }
  out.push(s);
}

function bare(text: string, out: Segment[]) {
  let last = 0;
  for (const m of text.matchAll(BARE)) {
    const start = m.index;
    let url = m[0];
    const tail = TRAILING.exec(url)?.[0] ?? '';
    url = url.slice(0, url.length - tail.length);
    // No credentials anywhere in the run (`https://a.com@evil.example`): then none of it links.
    const run = /^\S*/.exec(text.slice(start))?.[0] ?? url;
    if (!isSafeLink(url) || run.includes('@')) continue;
    push(out, { type: 'text', text: text.slice(last, start) });
    push(out, { type: 'link', text: url, url });
    last = start + url.length;
  }
  push(out, { type: 'text', text: text.slice(last) });
}

export function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(MD_LINK)) {
    const [whole, label = '', url = ''] = m;
    bare(text.slice(last, m.index), out);
    push(
      out,
      isSafeLink(url)
        ? { type: 'link', text: label, url }
        : { type: 'text', text: `${label} (${url})` },
    );
    last = m.index + whole.length;
  }
  bare(text.slice(last), out);
  return out;
}

/** Bold markers and heading hashes dropped; the words and line breaks stay. */
export function displayText(text: string): string {
  return text
    .replace(/^#{1,6}[ \t]+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1');
}
