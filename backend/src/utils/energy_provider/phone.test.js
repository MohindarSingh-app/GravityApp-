const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeIndianMobile } = require('./phone');

test('normalizes valid Indian emergency contact numbers and rejects invalid lengths or prefixes', () => {
  assert.equal(normalizeIndianMobile('9876543210'), '9876543210');
  assert.equal(normalizeIndianMobile('09876543210'), '9876543210');
  assert.equal(normalizeIndianMobile('+91 98765 43210'), '9876543210');
  assert.equal(normalizeIndianMobile('987654321'), null);
  assert.equal(normalizeIndianMobile('1234567890'), null);
  assert.equal(normalizeIndianMobile('98765432109'), null);
});
