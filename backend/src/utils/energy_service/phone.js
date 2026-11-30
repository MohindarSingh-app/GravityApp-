const AppError = require('./AppError');

const E164 = /^\+[1-9]\d{7,14}$/;
const IN_DIGITS = /^[6-9]\d{9}$/;

function normalizePhone(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    throw new AppError('Enter a valid phone number.', 422, 'VALIDATION_ERROR');
  }
  if (!/^\+?[\d\s().-]+$/.test(raw)) {
    throw new AppError('Enter a valid phone number.', 422, 'VALIDATION_ERROR');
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
    throw new AppError('Enter a valid phone number.', 422, 'VALIDATION_ERROR');
  }

  if (candidate.startsWith('+91') && !IN_DIGITS.test(candidate.slice(3))) {
    throw new AppError('Enter a valid phone number.', 422, 'VALIDATION_ERROR');
  }
  if (!E164.test(candidate)) {
    throw new AppError('Enter a valid phone number.', 422, 'VALIDATION_ERROR');
  }
  return candidate;
}

function isValidPhone(value) {
  try {
    normalizePhone(value);
    return true;
  } catch (_err) {
    return false;
  }
}

module.exports = { normalizePhone, isValidPhone };
