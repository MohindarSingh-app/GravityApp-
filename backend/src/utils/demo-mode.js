function isDemoModeEnabled(env = process.env) {
  return String(env.DEMO_MODE_ENABLED || '').trim().toLowerCase() === 'true';
}

module.exports = { isDemoModeEnabled };
