// ============================================================================
// Date Utilities — Fiscal period helpers for accounting
// ============================================================================

export function today(): Date {
  return new Date();
}

export function todayString(): string {
  return formatDate(today());
}

export function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

export function formatDateTime(date: Date): string {
  return date.toISOString();
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

export function addYears(date: Date, years: number): Date {
  const result = new Date(date);
  result.setFullYear(result.getFullYear() + years);
  return result;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

export function startOfQuarter(date: Date): Date {
  const quarter = Math.floor(date.getMonth() / 3);
  return new Date(date.getFullYear(), quarter * 3, 1);
}

export function endOfQuarter(date: Date): Date {
  const quarter = Math.floor(date.getMonth() / 3);
  return new Date(date.getFullYear(), (quarter + 1) * 3, 0);
}

export function startOfYear(date: Date): Date {
  return new Date(date.getFullYear(), 0, 1);
}

export function endOfYear(date: Date): Date {
  return new Date(date.getFullYear(), 11, 31);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isWithinRange(date: Date, start: Date, end: Date): boolean {
  return date >= startOfDay(start) && date <= endOfDay(end);
}

export function daysBetween(from: Date, to: Date): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.floor((to.getTime() - from.getTime()) / msPerDay);
}

export function getFiscalYear(date: Date): number {
  // Assuming fiscal year = calendar year
  // Override this for custom fiscal year configurations
  return date.getFullYear();
}

export function getFiscalQuarter(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1;
}

export function getFiscalMonth(date: Date): number {
  return date.getMonth() + 1;
}

export function getFiscalPeriodName(date: Date): string {
  return `${getFiscalYear(date)}-${String(getFiscalMonth(date)).padStart(2, "0")}`;
}

export function isOverdue(dueDate: Date, asOf: Date = today()): boolean {
  return dueDate < startOfDay(asOf);
}

export function daysOverdue(dueDate: Date, asOf: Date = today()): number {
  if (!isOverdue(dueDate, asOf)) return 0;
  return daysBetween(dueDate, asOf);
}
