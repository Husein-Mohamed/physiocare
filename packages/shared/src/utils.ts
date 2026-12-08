import { APPOINTMENT_TRANSITIONS, type AppointmentStatus } from './enums.js';

/** Round to 2 decimal places, avoiding binary float drift (e.g. 1.005 → 1.01). */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface InvoiceTotalsInput {
  items: { quantity: number; unitPrice: number }[];
  discount: number;
  taxRate: number;
}

/**
 * Invoice arithmetic shared by the API (authoritative) and the UI (live preview).
 * Tax is applied after the discount; the discount cannot exceed the subtotal.
 */
export function computeInvoiceTotals({ items, discount, taxRate }: InvoiceTotalsInput) {
  const lines = items.map((i) => round2(i.quantity * i.unitPrice));
  const subtotal = round2(lines.reduce((a, b) => a + b, 0));
  const appliedDiscount = round2(Math.min(Math.max(discount, 0), subtotal));
  const taxable = round2(subtotal - appliedDiscount);
  const tax = round2((taxable * taxRate) / 100);
  const total = round2(taxable + tax);
  return { lines, subtotal, discount: appliedDiscount, tax, total };
}

export function canTransition(from: AppointmentStatus, to: AppointmentStatus) {
  return from === to || APPOINTMENT_TRANSITIONS[from].includes(to);
}

/** Age in whole years at `at` (defaults to now). */
export function ageFrom(dateOfBirth: string | Date, at: Date = new Date()) {
  const dob = new Date(dateOfBirth);
  let age = at.getFullYear() - dob.getFullYear();
  const m = at.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < dob.getDate())) age--;
  return age;
}

export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
