export const normalizeDateOfBirthInput = (value: string) => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{0,2}(?:-\d{0,2})?$/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }

  const digits = trimmed.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

export const normalizeDateOfBirth = (value: string): string | null => {
  const trimmed = value.trim();
  let year: number;
  let month: number;
  let day: number;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const indian = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (indian) {
    day = Number(indian[1]);
    month = Number(indian[2]);
    year = Number(indian[3]);
  } else {
    return null;
  }

  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) return null;

  const now = new Date();
  if (date > now) return null;
  if (year < now.getFullYear() - 120) return null;

  const pad = (number: number) => String(number).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
};

