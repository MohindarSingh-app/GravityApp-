const INDIAN_MOBILE = /^[6-9]\d{9}$/;

function normalizeIndianMobile(value) {
  const raw = String(value || '').trim();
  if (!raw || !/^\+?[\d\s().-]+$/.test(raw)) return null;

  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && INDIAN_MOBILE.test(digits)) return digits;
  if (digits.length === 11 && digits.startsWith('0') && INDIAN_MOBILE.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91') && INDIAN_MOBILE.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

module.exports = { normalizeIndianMobile };
