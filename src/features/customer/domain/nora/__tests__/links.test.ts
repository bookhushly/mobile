import { displayText, segments } from '@/features/customer/domain/nora/links';

describe('segments', () => {
  it('makes bare https links tappable and leaves trailing punctuation out', () => {
    expect(segments('See https://bookhushly.com/help. Thanks')).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'link', text: 'https://bookhushly.com/help', url: 'https://bookhushly.com/help' },
      { type: 'text', text: '. Thanks' },
    ]);
  });

  it('keeps http and other schemes as plain text', () => {
    expect(segments('Go to http://x.com or javascript:alert(1)')).toEqual([
      { type: 'text', text: 'Go to http://x.com or javascript:alert(1)' },
    ]);
  });

  it('turns a markdown https link into its label', () => {
    expect(segments('Open [Help centre](https://bookhushly.com/help) now')).toEqual([
      { type: 'text', text: 'Open ' },
      { type: 'link', text: 'Help centre', url: 'https://bookhushly.com/help' },
      { type: 'text', text: ' now' },
    ]);
  });

  it('shows only the label of a markdown link that is not https', () => {
    expect(segments('[Click](http://evil.example) or [x](mailto:a@b.c)')).toEqual([
      { type: 'text', text: 'Click or x' },
    ]);
  });

  it('keeps line breaks and plain text as is', () => {
    expect(segments('One\nTwo')).toEqual([{ type: 'text', text: 'One\nTwo' }]);
    expect(segments('')).toEqual([]);
  });

  it('refuses https links with credentials or no host', () => {
    expect(segments('https://user:pw@evil.example/ and https:///x')).toEqual([
      { type: 'text', text: 'https://user:pw@evil.example/ and https:///x' },
    ]);
  });
});

describe('displayText', () => {
  it('drops bold markers and heading hashes but keeps the words', () => {
    expect(displayText('## Payments\nWe take **cards** and __transfers__')).toBe(
      'Payments\nWe take cards and transfers',
    );
  });
});
