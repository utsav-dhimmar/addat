/** Calendar facts for one date: enough to place it on a 365- or 366-tick dial. */
export interface YearProgress {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  /** One-based position of the date in its year. */
  readonly dayOfYear: number;
  readonly daysInYear: number;
  /** Length of each month in this year, January first. */
  readonly monthLengths: readonly number[];
  /** Zero-based day offset at which each month starts, January first. */
  readonly monthStarts: readonly number[];
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** Gregorian leap-year rule. */
export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Lays a calendar date onto its year. Throws a RangeError for a date that does not exist. */
export function yearProgress(year: number, month: number, day: number): YearProgress {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new RangeError("A calendar date needs three whole numbers");
  }
  const monthLengths = MONTH_LENGTHS.map((length, index) =>
    index === 1 && isLeapYear(year) ? 29 : length,
  );
  const length = monthLengths[month - 1];
  if (length === undefined || day < 1 || day > length) {
    throw new RangeError(`${year}-${month}-${day} is not a calendar date`);
  }
  const monthStarts = monthLengths.map((_, index) =>
    monthLengths.slice(0, index).reduce((sum, value) => sum + value, 0),
  );
  const dayOfYear = (monthStarts[month - 1] ?? 0) + day;
  const daysInYear = monthLengths.reduce((sum, value) => sum + value, 0);
  return { year, month, day, dayOfYear, daysInYear, monthLengths, monthStarts };
}
