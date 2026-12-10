if (process.env.NODE_ENV === 'production') {
  throw new Error('The local demo server cannot start with NODE_ENV=production.');
}

process.env.DEMO_MODE_ENABLED = 'true';
console.warn('DEMO MODE ENABLED: use an isolated local database with test accounts only.');
