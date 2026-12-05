const ALLOWED_PURPOSES = new Set(['login', 'signup', 'registration']);

function normalizeDemoIdentifier(identifier) {
  const value = String(identifier || '').trim();
  if (value.includes('@')) return value.toLowerCase();

  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return value.toLowerCase();
}

function parseDemoOtpAllowlist(value) {
  return String(value || '')
    .split(',')
    .map(normalizeDemoIdentifier)
    .filter(Boolean);
}

function isDemoOtpAllowed({ enabled, allowlist, identifier, purpose }) {
  if (enabled !== true || !ALLOWED_PURPOSES.has(String(purpose || '').toLowerCase())) {
    return false;
  }

  const normalizedIdentifier = normalizeDemoIdentifier(identifier);
  return Boolean(normalizedIdentifier)
    && Array.isArray(allowlist)
    && allowlist.includes(normalizedIdentifier);
}

module.exports = {
  normalizeDemoIdentifier,
  parseDemoOtpAllowlist,
  isDemoOtpAllowed,
};
