import { canHandOff, phaseOf, sendsVia } from '@/features/customer/domain/nora/status';

describe('phaseOf', () => {
  it('maps each status', () => {
    expect(phaseOf(null)).toBe('bot');
    expect(phaseOf('bot')).toBe('bot');
    expect(phaseOf('pending_human')).toBe('waiting');
    expect(phaseOf('active_human')).toBe('human');
    expect(phaseOf('resolved')).toBe('closed');
  });
});

describe('sendsVia', () => {
  it('goes to people directly and to Nora otherwise', () => {
    expect(sendsVia('bot')).toBe('route');
    expect(sendsVia('closed')).toBe('route');
    expect(sendsVia('waiting')).toBe('insert');
    expect(sendsVia('human')).toBe('insert');
  });
});

describe('canHandOff', () => {
  it('only while Nora is answering', () => {
    expect(canHandOff('bot')).toBe(true);
    expect(canHandOff('waiting')).toBe(false);
    expect(canHandOff('human')).toBe(false);
    expect(canHandOff('closed')).toBe(false);
  });
});
