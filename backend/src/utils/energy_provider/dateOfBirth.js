function normalizeDateOfBirth(value) {
  const trimmed = String(value || '').trim();
  let year;
  let month;
  let day;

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

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null;

  const now = new Date();
  if (date.getTime() > now.getTime()) return null;
  if (year < now.getUTCFullYear() - 120) return null;

  const pad = (number) => String(number).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

module.exports = { normalizeDateOfBirth };
