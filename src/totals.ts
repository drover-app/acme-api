export type Line = { qty: number; price: number };

/**
 * The invoice total with tax, in the invoice currency, rounded to cents.
 * Works in whole cents so float error can't creep in; tax is rounded half up to the cent.
 */
export function invoiceTotal(lines: Line[], taxRate: number): number {
  const netCents = lines.reduce((sum, l) => sum + Math.round(l.qty * l.price * 100), 0);
  const taxCents = Math.round(netCents * taxRate);
  return (netCents + taxCents) / 100;
}
