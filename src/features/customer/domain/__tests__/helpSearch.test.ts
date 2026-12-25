import { searchHelp } from '@/features/customer/domain/helpSearch';

const faq = (question: string, answer: string) => ({ question, answer });
const topics = [
  {
    id: 'a',
    title: 'Booking',
    icon: 'search',
    faqs: [
      faq('How do refunds work?', 'By the cancellation policy.'),
      faq('Can I cancel my booking?', 'Yes, policies vary.'),
    ],
  },
  {
    id: 'b',
    title: 'Safety',
    icon: 'shield',
    faqs: [faq('What’s a verified vendor?', 'One we checked.')],
  },
];
const asked = (q: string) => searchHelp(topics, q).map((f) => f.question);

it('finds nothing for an empty search', () => {
  expect(asked('  ')).toEqual([]);
});

it('puts a match in the question before one in the answer', () => {
  expect(asked('CANCEL')).toEqual(['Can I cancel my booking?', 'How do refunds work?']);
});

it('needs every word, across the question and its answer', () => {
  expect(asked('refunds policy')).toEqual(['How do refunds work?']);
  expect(asked('refunds pizza')).toEqual([]);
});

it('ignores which apostrophe was typed, or none', () => {
  expect(asked("what's")).toEqual(['What’s a verified vendor?']);
  expect(asked('whats')).toEqual(['What’s a verified vendor?']);
});
