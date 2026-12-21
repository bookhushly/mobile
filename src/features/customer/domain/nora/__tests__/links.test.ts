import { displayText, isSafeLink, segments } from '@/features/customer/domain/nora/links';

describe('segments', () => {
  it('makes bare bookhushly links tappable and leaves trailing punctuation out', () => {
    expect(segments('See https://bookhushly.com/help. Thanks')).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'link', text: 'https://bookhushly.com/help', url: 'https://bookhushly.com/help' },
      { type: 'text', text: '. Thanks' },
    ]);
  });

  it('makes www.bookhushly.com tappable', () => {
    expect(segments('https://www.bookhushly.com/x')).toEqual([
      { type: 'link', text: 'https://www.bookhushly.com/x', url: 'https://www.bookhushly.com/x' },
    ]);
  });

  it('keeps any other subdomain as plain text', () => {
    expect(segments('https://sub.bookhushly.com/x')).toEqual([
      { type: 'text', text: 'https://sub.bookhushly.com/x' },
    ]);
    expect(segments('[help](https://api.bookhushly.com/x)')).toEqual([
      { type: 'text', text: 'help (https://api.bookhushly.com/x)' },
    ]);
  });

  it('shows a markdown bookhushly link with its label', () => {
    expect(segments('Open [help](https://bookhushly.com/help) now')).toEqual([
      { type: 'text', text: 'Open ' },
      { type: 'link', text: 'help', url: 'https://bookhushly.com/help' },
      { type: 'text', text: ' now' },
    ]);
  });

  it('never puts a trusted-looking label over another destination', () => {
    expect(segments('[bookhushly.com](https://evil.example)')).toEqual([
      { type: 'text', text: 'bookhushly.com (https://evil.example)' },
    ]);
  });

  it('keeps a lookalike host as plain text', () => {
    expect(segments('Go to https://bookhushly.com.evil.example/pay')).toEqual([
      { type: 'text', text: 'Go to https://bookhushly.com.evil.example/pay' },
    ]);
  });

  it('keeps https to any other host as plain text', () => {
    expect(segments('See https://example.com/x')).toEqual([
      { type: 'text', text: 'See https://example.com/x' },
    ]);
  });

  it('keeps http, javascript: and mailto as plain text, markdown showing the real URL', () => {
    expect(segments('Go to http://bookhushly.com or javascript:alert(1)')).toEqual([
      { type: 'text', text: 'Go to http://bookhushly.com or javascript:alert(1)' },
    ]);
    expect(segments('[Click](http://bookhushly.com) or [x](javascript:alert(1))')).toEqual([
      { type: 'text', text: 'Click (http://bookhushly.com) or x (javascript:alert(1))' },
    ]);
    expect(segments('[Email us](mailto:support@bookhushly.com)')).toEqual([
      { type: 'text', text: 'Email us (mailto:support@bookhushly.com)' },
    ]);
    expect(segments('[run](javascript:void0)')).toEqual([
      { type: 'text', text: 'run (javascript:void0)' },
    ]);
  });

  it('refuses credentials, ports and a missing host', () => {
    expect(segments('https://user:pw@bookhushly.com/ and https:///x')).toEqual([
      { type: 'text', text: 'https://user:pw@bookhushly.com/ and https:///x' },
    ]);
    expect(isSafeLink('https://bookhushly.com@evil.example')).toBe(false);
    expect(isSafeLink('https://bookhushly.com:8443/x')).toBe(false);
    expect(isSafeLink('https://BOOKHUSHLY.com/x')).toBe(true);
    expect(isSafeLink('https://bookhushly.com')).toBe(true);
    expect(isSafeLink('https://evilbookhushly.com')).toBe(false);
    expect(isSafeLink('https://www.bookhushly.com')).toBe(true);
    expect(isSafeLink('https://a.www.bookhushly.com')).toBe(false);
  });

  it('keeps line breaks and plain text as is', () => {
    expect(segments('One\nTwo')).toEqual([{ type: 'text', text: 'One\nTwo' }]);
    expect(segments('')).toEqual([]);
  });
});

describe('displayText', () => {
  it('drops bold markers and heading hashes but keeps the words', () => {
    expect(displayText('## Payments\nWe take **cards** and __transfers__')).toBe(
      'Payments\nWe take cards and transfers',
    );
  });
});
