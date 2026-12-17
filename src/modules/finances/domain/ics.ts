/**
 * iCalendar (.ics) export so reminders live in Apple Calendar (no push server needed).
 * One recurring event per fixed charge/income, with an alarm N days before.
 */
import type { Recurring } from './types';
import { formatMoney } from './money';

const RRULE: Record<Recurring['frequency'], string> = {
  monthly: 'FREQ=MONTHLY',
  quarterly: 'FREQ=MONTHLY;INTERVAL=3',
  yearly: 'FREQ=YEARLY',
  weekly: 'FREQ=WEEKLY',
};

/** RFC 5545 text escaping, then line folding at 75 octets (approximated in characters). */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
}
const compact = (iso: string) => iso.slice(0, 10).replace(/-/g, '');

/** First occurrence on or after `from` (YYYY-MM-DD), day clamped to the month length. */
export function firstOccurrence(r: Recurring, from: string): string {
  const start = r.startDate && r.startDate > from ? r.startDate : from;
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  for (let i = 0; i < 24; i++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const d = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(r.dayOfMonth, last)).padStart(2, '0')}`;
    if (d >= start) return d;
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return start;
}

export function recurringToIcs(items: Recurring[], today: string, stamp = new Date()): string {
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Life OS//Finances//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Life OS – Finances'];
  for (const r of items.filter((x) => x.active && x.frequency !== 'weekly')) {
    const first = firstOccurrence(r, today);
    const next = new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7) - 1, +first.slice(8, 10) + 1)).toISOString().slice(0, 10);
    let rrule = RRULE[r.frequency];
    // Days 29-31 don't exist every month: use the last day of the month instead.
    if (r.frequency !== 'yearly') rrule += `;BYMONTHDAY=${r.dayOfMonth > 28 ? -1 : r.dayOfMonth}`;
    if (r.endDate) rrule += `;UNTIL=${compact(r.endDate)}`;
    const sign = r.kind === 'income' ? '+' : '−';
    const days = r.reminderDaysBefore ?? 1;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${r.id}@life-os`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${compact(first)}`,
      `DTEND;VALUE=DATE:${compact(next)}`,
      `RRULE:${rrule}`,
      fold(`SUMMARY:${esc(`${r.name} ${sign}${formatMoney(r.amount)}`)}`),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      fold(`DESCRIPTION:${esc(`${r.kind === 'income' ? 'À recevoir' : 'À payer'} : ${r.name}`)}`),
      // All-day event: fire at 9:00, `days` days before.
      `TRIGGER:${days > 0 ? `-PT${days * 24 - 9}H` : 'PT9H'}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
