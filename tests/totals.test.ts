import { describe, expect, it } from "vitest";
import { invoiceTotal } from "../src/totals";

describe("invoiceTotal", () => {
  it("adds tax to the lines", () => {
    expect(invoiceTotal([{ qty: 2, price: 10 }], 0.2)).toBe(24);
  });

  it("rounds to cents", () => {
    expect(invoiceTotal([{ qty: 3, price: 19.99 }], 0.23)).toBe(73.76);
  });

  it("rounds a half cent of tax up", () => {
    // tax on 0.50 at 25% is 0.125
    expect(invoiceTotal([{ qty: 1, price: 0.5 }], 0.25)).toBe(0.63);
  });

  it("has no floating-point drift when adding lines", () => {
    expect(invoiceTotal([{ qty: 1, price: 0.1 }, { qty: 1, price: 0.2 }], 0)).toBe(0.3);
  });

  it("never goes below zero when a credit is larger than the lines", () => {
    expect(invoiceTotal([{ qty: 1, price: 10 }, { qty: 1, price: -15 }], 0.2)).toBe(0);
  });

  it("is zero for no lines", () => {
    expect(invoiceTotal([], 0.23)).toBe(0);
  });
});
