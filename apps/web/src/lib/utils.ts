import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from 'date-fns';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

let currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

/** Set once from the clinic settings; the app shell remounts pages when it changes. Idempotent. */
export function setMoneyCurrency(code: string) {
  if (currency.resolvedOptions().currency === code) return;
  try {
    currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: code });
  } catch {
    // Unknown ISO code: keep the previous formatter.
  }
}
export const money = (n: number) => currency.format(n);

export const fmtDate = (d: string | Date) => format(new Date(d), 'd MMM yyyy');
export const fmtTime = (d: string | Date) => format(new Date(d), 'HH:mm');
export const fmtDateTime = (d: string | Date) => format(new Date(d), 'd MMM yyyy, HH:mm');
export const fmtRelativeDay = (d: string | Date) => {
  const date = new Date(d);
  if (isToday(date)) return `Today, ${format(date, 'HH:mm')}`;
  if (isTomorrow(date)) return `Tomorrow, ${format(date, 'HH:mm')}`;
  if (isYesterday(date)) return `Yesterday, ${format(date, 'HH:mm')}`;
  return format(date, 'EEE d MMM, HH:mm');
};
export const fromNow = (d: string | Date) => formatDistanceToNowStrict(new Date(d), { addSuffix: true });

/** `YYYY-MM-DD` for <input type="date"> in local time. */
export const toDateInput = (d: string | Date | null | undefined) => (d ? format(new Date(d), 'yyyy-MM-dd') : '');
/** `YYYY-MM-DDTHH:mm` for <input type="datetime-local"> in local time. */
export const toDateTimeInput = (d: string | Date) => format(new Date(d), "yyyy-MM-dd'T'HH:mm");

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
