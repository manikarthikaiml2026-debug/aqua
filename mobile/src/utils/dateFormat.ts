function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats an ISO date string (YYYY-MM-DD), monthly bucket (YYYY-MM),
 * ISO timestamp, or Date object as DD-MM-YYYY (or MM-YYYY for monthly buckets).
 */
export function formatDateDMY(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-');
      return `${d}-${m}-${y}`;
    }
    if (/^\d{4}-\d{2}$/.test(trimmed)) {
      const [y, m] = trimmed.split('-');
      return `${m}-${y}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${pad2(parsed.getDate())}-${pad2(parsed.getMonth() + 1)}-${parsed.getFullYear()}`;
    }
    return trimmed;
  }
  if (Number.isNaN(value.getTime())) return '';
  return `${pad2(value.getDate())}-${pad2(value.getMonth() + 1)}-${value.getFullYear()}`;
}

/**
 * Formats an ISO timestamp or Date as "DD-MM-YYYY, HH:MM" (24-hour).
 */
export function formatTimestampDMY(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * Parses a user-entered DD-MM-YYYY string (also accepts DD/MM/YYYY)
 * into a validated ISO YYYY-MM-DD string for backend API calls.
 */
export function parseDMYToIso(input: string): string | null {
  const cleaned = input.trim().replace(/\//g, '-');
  const match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(cleaned);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Compact day + month format for graphs (e.g. "23 Dec", or "Dec 26" for monthly buckets).
 */
export function formatChartDateDM(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [, m, d] = trimmed.split('-');
      const mon = SHORT_MONTHS[Number(m) - 1] ?? m;
      return `${Number(d)} ${mon}`;
    }
    if (/^\d{4}-\d{2}$/.test(trimmed)) {
      const [y, m] = trimmed.split('-');
      const mon = SHORT_MONTHS[Number(m) - 1] ?? m;
      return `${mon} ${y.slice(2)}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getDate()} ${SHORT_MONTHS[parsed.getMonth()]}`;
    }
    return trimmed;
  }
  if (Number.isNaN(value.getTime())) return '';
  return `${value.getDate()} ${SHORT_MONTHS[value.getMonth()]}`;
}

export function todayDMY(): string {
  return formatDateDMY(new Date());
}

export function daysAgoDMY(days: number): string {
  return formatDateDMY(new Date(Date.now() - days * 86400000));
}
