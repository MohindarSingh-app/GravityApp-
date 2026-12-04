const assert = require('node:assert/strict');
const test = require('node:test');
const { isDemoModeEnabled } = require('./demo-mode');

test('demo mode is enabled only by an explicit true value', () => {
  assert.equal(isDemoModeEnabled({ DEMO_MODE_ENABLED: 'true' }), true);
  assert.equal(isDemoModeEnabled({ DEMO_MODE_ENABLED: 'false' }), false);
  assert.equal(isDemoModeEnabled({}), false);
  assert.equal(isDemoModeEnabled({ DEMO_MODE_ENABLED: 'yes' }), false);
});
