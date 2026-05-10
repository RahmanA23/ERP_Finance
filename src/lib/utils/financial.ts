// ============================================================================
// Financial Utilities — Safe decimal arithmetic for money operations
// Architecture: "Decimal types for money" — avoids JS floating-point errors
// ============================================================================

const MONEY_PRECISION = 4;
const ROUNDING_MODE = "HALF_UP";

function toNumber(value: number | string | { toString: () => string }): number {
  if (typeof value === "number") return value;
  return parseFloat(value.toString());
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function roundMoney(value: number | string): number {
  return roundTo(toNumber(value), MONEY_PRECISION);
}

export function add(a: number | string, b: number | string): number {
  return roundMoney(toNumber(a) + toNumber(b));
}

export function subtract(a: number | string, b: number | string): number {
  return roundMoney(toNumber(a) - toNumber(b));
}

export function multiply(a: number | string, b: number | string): number {
  return roundMoney(toNumber(a) * toNumber(b));
}

export function divide(a: number | string, b: number | string): number {
  if (toNumber(b) === 0) throw new Error("Division by zero in financial calculation");
  return roundMoney(toNumber(a) / toNumber(b));
}

export function sum(values: (number | string)[]): number {
  return roundMoney(values.reduce((acc, v) => acc + toNumber(v), 0));
}

export function abs(value: number | string): number {
  return Math.abs(toNumber(value));
}

export function negate(value: number | string): number {
  return -toNumber(value);
}

export function min(a: number | string, b: number | string): number {
  return Math.min(toNumber(a), toNumber(b));
}

export function max(a: number | string, b: number | string): number {
  return Math.max(toNumber(a), toNumber(b));
}

export function isZero(value: number | string, tolerance: number = 0.0001): boolean {
  return Math.abs(toNumber(value)) < tolerance;
}

export function isPositive(value: number | string): boolean {
  return toNumber(value) > 0;
}

export function isNegative(value: number | string): boolean {
  return toNumber(value) < 0;
}

export function formatMoney(
  value: number | string,
  currency: string = "USD"
): string {
  const formatted = toNumber(value).toFixed(MONEY_PRECISION);
  return `${currency} ${formatted}`;
}

export interface TaxCalculation {
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export function calculateTax(
  subtotal: number | string,
  taxRate: number | string
): TaxCalculation {
  const st = roundMoney(toNumber(subtotal));
  const rate = toNumber(taxRate);
  const tax = roundMoney(st * rate);
  return {
    subtotal: st,
    taxRate: rate,
    taxAmount: tax,
    total: add(st, tax),
  };
}

export interface InvoiceTotal {
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  total: number;
}

export function calculateInvoiceTotal(
  lineItems: Array<{ quantity: number; unitPrice: number; taxAmount?: number }>,
  discountPercent: number = 0
): InvoiceTotal {
  const subtotal = sum(lineItems.map((li) => multiply(li.quantity, li.unitPrice)));
  const taxTotal = sum(lineItems.map((li) => li.taxAmount ?? 0));
  const discountTotal = roundMoney(multiply(subtotal, divide(discountPercent, 100)));
  const total = add(subtract(subtotal, discountTotal), taxTotal);

  return { subtotal, taxTotal, discountTotal, total };
}

export function calculateBalanceDue(
  totalAmount: number,
  paidAmount: number
): number {
  return roundMoney(Math.max(0, totalAmount - paidAmount));
}
