/** Calendar dates as "YYYY-MM-DD" strings, computed in UTC so time zones never shift a day. */
export type IsoDate = string;

const toUtc = (d: IsoDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromUtc = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: IsoDate, n: number) => fromUtc(toUtc(d) + n * 86_400_000);
export const diffDays = (a: IsoDate, b: IsoDate) => Math.round((toUtc(a) - toUtc(b)) / 86_400_000);
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12

/** Same day next month, clamped (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(d: IsoDate, n: number): IsoDate {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12 + 1;
  const day = Math.min(Number(d.slice(8, 10)), daysInMonth(yy, mm));
  return `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The date in month (y, m) for a given day of month, clamped to the month's length. */
export function dayInMonth(y: number, m: number, day: number): IsoDate {
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, daysInMonth(y, m))).padStart(2, '0')}`;
}

export function todayIso(now = new Date()): IsoDate {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
export const formatShort = (d: IsoDate) => fmt.format(new Date(toUtc(d)));
export const formatLong = (d: IsoDate) => fmtLong.format(new Date(toUtc(d)));
