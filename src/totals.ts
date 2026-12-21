export type Line = { qty: number; price: number };

/** The invoice total with tax, in the invoice currency. */
export function invoiceTotal(lines: Line[], taxRate: number): number {
  const net = lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  return net * (1 + taxRate);
}
