import { describe, expect, it } from "vitest";
import { invoiceTotal } from "../src/totals";

describe("invoiceTotal", () => {
  it("adds tax to the lines", () => {
    expect(invoiceTotal([{ qty: 2, price: 10 }], 0.2)).toBe(24);
  });

  it("rounds to cents", () => {
    expect(invoiceTotal([{ qty: 3, price: 19.99 }], 0.23)).toBe(73.76);
  });

  it("is zero for no lines", () => {
    expect(invoiceTotal([], 0.23)).toBe(0);
  });
});
