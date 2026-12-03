export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

export function endOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

export function addUtcDays(base: Date, days: number): Date {
  const d = startOfUtcDay(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function diffCalendarDays(target: Date, base: Date): number {
  const ms = startOfUtcDay(target).getTime() - startOfUtcDay(base).getTime();
  return Math.round(ms / 86_400_000);
}

export function getIsoWeekStart(date: Date): Date {
  const utcDay = date.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday, 0, 0, 0, 0)
  );
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
