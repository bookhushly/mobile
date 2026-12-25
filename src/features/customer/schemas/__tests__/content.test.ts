import { helpDoc, legalDoc } from '@/features/customer/schemas/content';

const doc = (blocks: unknown[]) => ({
  slug: 'terms',
  title: 'Terms of Service',
  subtitle: 's',
  updated: 'January 2025',
  sections: [{ id: 'a', title: '1. Introduction', blocks }],
});

it('reads every block type, a web link as its words', () => {
  const r = legalDoc.parse(
    doc([
      { type: 'p', text: 'x' },
      { type: 'h', text: 'x' },
      { type: 'note', title: 't', text: 'x' },
      { type: 'list', items: ['one', { text: 'Delete your account', href: '/account/delete' }] },
      {
        type: 'groups',
        items: [
          { title: 'g', text: 'x' },
          { title: 'h', items: ['y'] },
        ],
      },
      { type: 'contact', items: [{ label: 'Email', value: 'a@b.co' }] },
    ]),
  );
  expect(r.sections[0]?.blocks).toHaveLength(6);
  expect(r.sections[0]?.blocks[3]).toEqual({ type: 'list', items: ['one', 'Delete your account'] });
});

it('refuses a document with a block it can’t show: never a legal text with a part missing', () => {
  expect(legalDoc.safeParse(doc([{ type: 'table', rows: [] }])).success).toBe(false);
  expect(legalDoc.safeParse({ ...doc([]), sections: [] }).success).toBe(false);
});

it('keeps a help topic whose icon the app doesn’t know', () => {
  const topic = { id: 'a', title: 'A', icon: 'rocket', faqs: [{ question: 'q', answer: 'a' }] };
  expect(helpDoc.safeParse({ categories: [topic] }).success).toBe(true);
});
