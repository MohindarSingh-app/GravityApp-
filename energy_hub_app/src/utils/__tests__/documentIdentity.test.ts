import { describe, expect, it } from '@jest/globals';
import { createDocumentIdentity, isDuplicateDocumentIdentity } from '../documentIdentity';

describe('documentIdentity', () => {
  it('creates a stable identity from file metadata and content', () => {
    const base64 = 'A'.repeat(500);
    const first = createDocumentIdentity({ name: ' Aadhaar.PDF ', size: 12345, base64 });
    const second = createDocumentIdentity({ name: 'aadhaar.pdf', size: 12345, base64 });
    expect(first).toBe(second);
  });

  it('detects a duplicate while allowing a different document', () => {
    const identity = createDocumentIdentity({ name: 'aadhaar.pdf', size: 12345, base64: 'ABC123' });
    expect(isDuplicateDocumentIdentity(identity, { aadhaar: identity })).toBe(true);
    expect(isDuplicateDocumentIdentity('different|identity', { aadhaar: identity })).toBe(false);
  });
});
