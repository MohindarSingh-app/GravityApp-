const E164 = /^\+[1-9]\d{7,14}$/;
const IN_DIGITS = /^[6-9]\d{9}$/;

export function normalizePhone(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    throw new Error('Enter a valid phone number.');
  }
  if (!/^\+?[\d\s().-]+$/.test(raw)) {
    throw new Error('Enter a valid phone number.');
  }

  const digits = raw.replace(/\D/g, '');
  const hasCountryPrefix = raw.startsWith('+');
  let candidate;
  if (hasCountryPrefix) {
    candidate = `+${digits}`;
  } else if (digits.length === 10 && IN_DIGITS.test(digits)) {
    candidate = `+91${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0') && IN_DIGITS.test(digits.slice(1))) {
    candidate = `+91${digits.slice(1)}`;
  } else if (digits.length === 12 && digits.startsWith('91') && IN_DIGITS.test(digits.slice(2))) {
    candidate = `+${digits}`;
  } else {
    throw new Error('Enter a valid 10-digit mobile number (e.g. 9876543210).');
  }

  if (candidate.startsWith('+91') && !IN_DIGITS.test(candidate.slice(3))) {
    throw new Error('Enter a valid 10-digit mobile number (e.g. 9876543210).');
  }
  if (!E164.test(candidate)) {
    throw new Error('Enter a valid 10-digit mobile number (e.g. 9876543210).');
  }
  return candidate;
}

export function formatPhone(value) {
  try {
    return normalizePhone(value);
  } catch (_error) {
    return String(value || '').trim();
  }
}
