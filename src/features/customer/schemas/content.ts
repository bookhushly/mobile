import { z } from 'zod';

// `GET /api/content/{terms|privacy|help}` (web PR 310, `lib/content/index.js` describes the blocks).
// Strict about block types on purpose: a legal document with a part missing must never read as
// whole, so an unknown block fails the load and the page offers the website's copy instead.

const item = z.union([
  z.string(),
  // A link on the website, plain text here.
  z.object({ text: z.string() }).transform((i) => i.text),
]);

const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('p'), text: z.string() }),
  z.object({ type: z.literal('h'), text: z.string() }),
  z.object({ type: z.literal('note'), title: z.string(), text: z.string() }),
  z.object({ type: z.literal('list'), items: z.array(item) }),
  z.object({
    type: z.literal('groups'),
    items: z.array(
      z.object({ title: z.string(), text: z.string().optional(), items: z.array(item).optional() }),
    ),
  }),
  z.object({
    type: z.literal('contact'),
    items: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
]);

const section = z.object({ id: z.string(), title: z.string(), blocks: z.array(block) });

export const legalDoc = z.object({
  title: z.string(),
  updated: z.string(),
  sections: z.array(section).min(1),
});

const faq = z.object({ question: z.string(), answer: z.string() });
const topic = z.object({
  id: z.string(),
  title: z.string(),
  /** A lucide name; one the app doesn't know gets a question mark. */
  icon: z.string(),
  faqs: z.array(faq).min(1),
});

export const helpDoc = z.object({ categories: z.array(topic).min(1) });

export const legalSlug = z.enum(['terms', 'privacy']);

export type LegalSlug = z.infer<typeof legalSlug>;
export type LegalDoc = z.infer<typeof legalDoc>;
export type LegalSection = z.infer<typeof section>;
export type LegalBlock = z.infer<typeof block>;
export type HelpDoc = z.infer<typeof helpDoc>;
export type HelpTopic = z.infer<typeof topic>;
export type Faq = z.infer<typeof faq>;
