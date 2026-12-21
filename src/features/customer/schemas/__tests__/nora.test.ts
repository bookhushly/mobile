import { AGENT_NAME_MAX, conversationRow } from '@/features/customer/schemas/nora';

const C1 = '7d0f0c4e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const name = (assigned_name: unknown) =>
  conversationRow.parse({ id: C1, status: 'active_human', assigned_name }).assigned_name;

describe('conversationRow assigned_name', () => {
  it('is trimmed and capped at 40 characters', () => {
    expect(name('  Ada  ')).toBe('Ada');
    expect(name('x'.repeat(100))).toBe('x'.repeat(AGENT_NAME_MAX));
    expect(AGENT_NAME_MAX).toBe(40);
  });
  it('empty or blank is no name', () => {
    expect(name('')).toBeNull();
    expect(name('   ')).toBeNull();
  });
  it('null stays null; a missing column stays absent', () => {
    expect(name(null)).toBeNull();
    expect(conversationRow.parse({ id: C1, status: 'bot' }).assigned_name).toBeUndefined();
  });
});
