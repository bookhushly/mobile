import type { Faq, HelpTopic } from '@/features/customer/schemas/content';

const fold = (s: string) => s.toLowerCase().replace(/[’']/g, '');

/** Questions holding every word typed, those with the words in the question itself first. */
export function searchHelp(topics: readonly HelpTopic[], query: string): Faq[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string) => words.every((w) => fold(text).includes(w));
  const all = topics.flatMap((t) => t.faqs);
  const inQuestion = all.filter((f) => has(f.question));
  const inAnswer = all.filter((f) => !has(f.question) && has(`${f.question} ${f.answer}`));
  return [...inQuestion, ...inAnswer];
}
