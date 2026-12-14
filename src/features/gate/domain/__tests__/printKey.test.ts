import { hashPrintKey } from '@/features/gate/domain/printKey';

describe('hashPrintKey', () => {
  it('is the lowercase hex SHA-256 of the key', () => {
    expect(hashPrintKey('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
