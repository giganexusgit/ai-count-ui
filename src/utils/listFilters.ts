export interface DateRangeFilter {
  from: string;
  to: string;
}

export type DatePeriodFilter =
  | 'ALL'
  | 'TODAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'LAST_30_DAYS';

export type SortOption =
  | 'date-desc'
  | 'date-asc'
  | 'amount-desc'
  | 'amount-asc'
  | 'number-asc'
  | 'number-desc'
  | 'party-asc';

export const DATE_PERIOD_OPTIONS: Array<{ value: DatePeriodFilter; label: string }> = [
  { value: 'ALL', label: 'All Dates' },
  { value: 'TODAY', label: 'Today' },
  { value: 'THIS_WEEK', label: 'This Week' },
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'LAST_30_DAYS', label: 'Last 30 Days' },
];

export const SORT_OPTIONS = (partyLabel: string, numberLabel: string): Array<{ value: SortOption; label: string }> => [
  { value: 'date-desc', label: 'Date: Newest First' },
  { value: 'date-asc', label: 'Date: Oldest First' },
  { value: 'amount-desc', label: 'Amount: High to Low' },
  { value: 'amount-asc', label: 'Amount: Low to High' },
  { value: 'number-asc', label: `${numberLabel}: A–Z` },
  { value: 'number-desc', label: `${numberLabel}: Z–A` },
  { value: 'party-asc', label: `${partyLabel}: A–Z` },
];

/**
 * Checks whether a record date string falls inside a customizable From/To YYYY-MM-DD range.
 */
export function matchesDateRange(dateStr: string | undefined, range: DateRangeFilter): boolean {
  if (!range.from && !range.to) return true;
  if (!dateStr) return false;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return false;

  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  const ymd = `${y}-${m}-${d}`;

  if (range.from && ymd < range.from) return false;
  if (range.to && ymd > range.to) return false;
  return true;
}

/**
 * Checks whether a record date string falls inside the selected preset period.
 */
export function matchesDatePeriod(dateStr: string | undefined, period: DatePeriodFilter): boolean {
  if (period === 'ALL') return true;
  if (!dateStr) return false;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const recordDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());

  switch (period) {
    case 'TODAY':
      return recordDay.getTime() === startOfToday.getTime();
    case 'THIS_WEEK': {
      const startOfWeek = new Date(startOfToday);
      startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay());
      return recordDay >= startOfWeek && recordDay <= startOfToday;
    }
    case 'THIS_MONTH':
      return (
        recordDay.getFullYear() === startOfToday.getFullYear() &&
        recordDay.getMonth() === startOfToday.getMonth()
      );
    case 'LAST_30_DAYS': {
      const cutoff = new Date(startOfToday);
      cutoff.setDate(startOfToday.getDate() - 30);
      return recordDay >= cutoff && recordDay <= startOfToday;
    }
    default:
      return true;
  }
}

/**
 * Returns a sorted shallow copy of records using the selected sort option.
 */
export function sortRecords<T>(
  items: T[],
  sortBy: SortOption,
  accessors: {
    getDate: (item: T) => string;
    getAmount: (item: T) => number;
    getNumber: (item: T) => string;
    getParty: (item: T) => string;
  },
): T[] {
  return [...items].sort((a, b) => {
    switch (sortBy) {
      case 'date-asc':
        return (Date.parse(accessors.getDate(a)) || 0) - (Date.parse(accessors.getDate(b)) || 0);
      case 'date-desc':
        return (Date.parse(accessors.getDate(b)) || 0) - (Date.parse(accessors.getDate(a)) || 0);
      case 'amount-asc':
        return accessors.getAmount(a) - accessors.getAmount(b);
      case 'amount-desc':
        return accessors.getAmount(b) - accessors.getAmount(a);
      case 'number-asc':
        return accessors.getNumber(a).localeCompare(accessors.getNumber(b), undefined, { numeric: true });
      case 'number-desc':
        return accessors.getNumber(b).localeCompare(accessors.getNumber(a), undefined, { numeric: true });
      case 'party-asc':
        return accessors.getParty(a).localeCompare(accessors.getParty(b));
      default:
        return 0;
    }
  });
}
