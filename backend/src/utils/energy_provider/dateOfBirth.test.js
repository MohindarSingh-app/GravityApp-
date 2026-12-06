const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeDateOfBirth } = require('./dateOfBirth');

test('normalizes valid DOB formats and rejects invalid values', () => {
  assert.equal(normalizeDateOfBirth('31/01/1990'), '1990-01-31');
  assert.equal(normalizeDateOfBirth('1990-01-31'), '1990-01-31');
  assert.equal(normalizeDateOfBirth('31/02/1990'), null);
  assert.equal(normalizeDateOfBirth('2099-01-01'), null);
  assert.equal(normalizeDateOfBirth('01-01-1990'), null);
});
