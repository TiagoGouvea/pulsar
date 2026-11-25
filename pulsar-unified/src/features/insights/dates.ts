import { isLocalDate } from '@features/entries/model';

/**
 * Pure calendar helpers for the insights engine. All arithmetic works on
 * `YYYY-MM-DD` keys through UTC dates, so no timezone or DST drift can change
 * the rolling window between calls.
 */

const DAY_MS = 86_400_000;

function parseParts(localDate: string): { year: number; month: number; day: number } | null {
  if (!isLocalDate(localDate)) return null;
  const [year, month, day] = localDate.split('-').map(Number);
  return { year, month, day };
}

/** Adds (or subtracts) whole calendar days from a `YYYY-MM-DD` key. */
export function addLocalDays(localDate: string, days: number): string {
  const parts = parseParts(localDate);
  if (!parts) return localDate;
  const utc = Date.UTC(parts.year, parts.month - 1, parts.day);
  const shifted = new Date(utc + days * DAY_MS);
  const year = String(shifted.getUTCFullYear()).padStart(4, '0');
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Inclusive ascending list of calendar days between two keys. */
export function localDatesInRange(from: string, to: string): string[] {
  const days: string[] = [];
  if (!isLocalDate(from) || !isLocalDate(to)) return days;
  for (let cursor = from; cursor <= to; cursor = addLocalDays(cursor, 1)) {
    days.push(cursor);
    if (days.length > 400) break; // defensive cap, never hit by valid input
  }
  return days;
}

/**
 * The rolling analysis window: the last `size` calendar days ending on
 * `today`, inclusive and ascending.
 */
export function rollingWindowDays(today: string, size: number): string[] {
  return localDatesInRange(addLocalDays(today, -(size - 1)), today);
}

const SHORT_DAY_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short'
});

const FULL_DAY_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric'
});

function toDate(localDate: string): Date | null {
  const parts = parseParts(localDate);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

/** Short deterministic label such as `12 de nov.`. */
export function shortDayLabel(localDate: string): string {
  const date = toDate(localDate);
  return date ? SHORT_DAY_FORMAT.format(date) : localDate;
}

/** Full deterministic label such as `12 de novembro de 2026`. */
export function fullDayLabel(localDate: string): string {
  const date = toDate(localDate);
  return date ? FULL_DAY_FORMAT.format(date) : localDate;
}

/**
 * Relative label used inside phrases: `hoje`, `ontem` or a short date. The
 * caller provides the reference day, so the output never depends on the wall
 * clock and tests stay deterministic.
 */
export function relativeDayLabel(localDate: string, today: string): string {
  if (localDate === today) return 'hoje';
  if (localDate === addLocalDays(today, -1)) return 'ontem';
  return shortDayLabel(localDate);
}
