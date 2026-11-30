import { normalizePhone } from '../utils/phone';

describe('Indian mobile number normalization', () => {
  it('normalizes a valid 10-digit Indian mobile number', () => {
    expect(normalizePhone('9876543210')).toBe('+919876543210');
  });

  it('rejects a 10-digit number that cannot be an Indian mobile instead of treating it as a country code', () => {
    expect(() => normalizePhone('2134567890')).toThrow('Enter a valid 10-digit mobile number');
  });
});
