import {
  AVATAR_PEOPLE,
  AVATAR_TONES,
  parseAvatar,
  serialiseAvatar,
} from '@/features/customer/domain/avatars';

describe('avatars (picked by the customer, never inferred)', () => {
  it('has eight people in four tones', () => {
    expect(AVATAR_PEOPLE).toHaveLength(8);
    expect(AVATAR_TONES).toHaveLength(4);
  });

  it('round-trips every choice through storage', () => {
    for (const person of AVATAR_PEOPLE) {
      for (const tone of AVATAR_TONES) {
        expect(parseAvatar(serialiseAvatar({ person, tone }))).toEqual({ person, tone });
      }
    }
  });

  it('reads anything else as no choice (initials)', () => {
    expect(parseAvatar(null)).toBeNull();
    expect(parseAvatar('')).toBeNull();
    expect(parseAvatar('waves')).toBeNull(); // the abstract marks from before
    expect(parseAvatar('braids')).toBeNull();
    expect(parseAvatar('braids:green')).toBeNull();
    expect(parseAvatar('male:brown')).toBeNull();
    expect(parseAvatar('braids:brown:x')).toBeNull();
    expect(parseAvatar('BRAIDS:brown')).toBeNull();
  });
});
