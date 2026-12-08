// Customer avatars (owner decisions 2026-12-08): eight illustrated people in four skin tones, picked
// by the customer in Account. Nothing is inferred about who someone is (no gender or ethnicity is
// collected or stored); until they pick, their initials show. The choice is kept on this phone only;
// the web has no field for it.

export const AVATAR_PEOPLE = [
  'beard',
  'glasses',
  'locs',
  'elder',
  'braids',
  'gele',
  'hijab',
  'puff',
] as const;
export type AvatarPerson = (typeof AVATAR_PEOPLE)[number];

export const AVATAR_TONES = ['deep', 'brown', 'medium', 'light'] as const;
export type AvatarTone = (typeof AVATAR_TONES)[number];

/** The tone the picker starts on before anyone has chosen one. */
export const DEFAULT_TONE: AvatarTone = 'brown';

export type Avatar = { person: AvatarPerson; tone: AvatarTone };

const isPerson = (v: string): v is AvatarPerson => (AVATAR_PEOPLE as readonly string[]).includes(v);
const isTone = (v: string): v is AvatarTone => (AVATAR_TONES as readonly string[]).includes(v);

/** How a choice is stored: `person:tone`. */
export function serialiseAvatar(avatar: Avatar): string {
  return `${avatar.person}:${avatar.tone}`;
}

/** A stored value as a choice; anything unknown (an older or newer app's value) reads as none. */
export function parseAvatar(raw: string | null): Avatar | null {
  if (raw === null) return null;
  const [person = '', tone = '', ...rest] = raw.split(':');
  if (rest.length > 0 || !isPerson(person) || !isTone(tone)) return null;
  return { person, tone };
}
