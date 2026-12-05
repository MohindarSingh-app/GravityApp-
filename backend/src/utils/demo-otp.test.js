const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isDemoOtpAllowed,
  parseDemoOtpAllowlist,
} = require('./demo-otp');

test('demo OTP allowlist matches normalized demo identities and auth purposes only', () => {
  const allowlist = parseDemoOtpAllowlist(' +91 90000 00001,Demo@Example.test ');

  assert.equal(isDemoOtpAllowed({
    enabled: true,
    allowlist,
    identifier: '9000000001',
    purpose: 'login',
  }), true);
  assert.equal(isDemoOtpAllowed({
    enabled: true,
    allowlist,
    identifier: 'demo@example.test',
    purpose: 'signup',
  }), true);
  assert.equal(isDemoOtpAllowed({
    enabled: false,
    allowlist,
    identifier: '9000000001',
    purpose: 'login',
  }), false);
  assert.equal(isDemoOtpAllowed({
    enabled: true,
    allowlist,
    identifier: '9000000001',
    purpose: 'password_reset',
  }), false);
  assert.equal(isDemoOtpAllowed({
    enabled: true,
    allowlist,
    identifier: '9000000002',
    purpose: 'login',
  }), false);
});
