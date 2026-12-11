import { describe, expect, it } from "vitest";
import { joinCart, maxQtyFor, nextQty, MAX_PER_LINE } from "../src/lib/cart.js";

const P = (sku, price, stock, name = sku) => ({ sku, name, price, stock });
const bySku = { A: P("A", 100, 10), B: P("B", 50, 2), C: P("C", 70, 0) };

describe("joinCart", () => {
  it("prices lines from live products and totals them", () => {
    const cart = joinCart([{ sku: "B", qty: 2 }, { sku: "A", qty: 3 }], bySku);
    expect(cart.items.map((i) => i.sku)).toEqual(["A", "B"]);
    expect(cart.total).toBe(3 * 100 + 2 * 50);
    expect(cart.count).toBe(5);
    expect(cart.hasProblems).toBe(false);
  });
  it("flags out of stock, over-stock and removed products", () => {
    const cart = joinCart([{ sku: "C", qty: 1 }, { sku: "B", qty: 5 }, { sku: "Z", qty: 1 }], bySku);
    expect(cart.items.map((i) => i.problem)).toEqual(["Only 2 left", "Out of stock", "No longer available"]);
    expect(cart.hasProblems).toBe(true);
    expect(cart.total).toBe(5 * 50 + 70 * 1); // priced lines still counted; the problems block checkout instead
  });
  it("handles an empty cart", () => {
    expect(joinCart([], bySku)).toEqual({ items: [], count: 0, total: 0, hasProblems: false });
  });
});

describe("nextQty", () => {
  it("adds within limits", () => expect(nextQty(0, 1, bySku.A)).toEqual({ qty: 1, reason: null }));
  it("never exceeds stock, and says why", () => {
    expect(nextQty(2, 1, bySku.B)).toMatchObject({ qty: 2, reason: expect.stringMatching(/only 2/i) });
  });
  it("never exceeds the per-line limit", () => {
    const plenty = P("P", 1, 500);
    expect(maxQtyFor(plenty)).toBe(MAX_PER_LINE);
    expect(nextQty(MAX_PER_LINE, 1, plenty).reason).toMatch(/at most 20/);
  });
  it("refuses out-of-stock and unknown products", () => {
    expect(nextQty(0, 1, bySku.C).reason).toMatch(/out of stock/i);
    expect(nextQty(0, 1, undefined).reason).toMatch(/no longer available/i);
  });
  it("reduces without complaint and never below zero", () => {
    expect(nextQty(3, -1, bySku.A)).toEqual({ qty: 2, reason: null });
    expect(nextQty(1, -5, bySku.A)).toEqual({ qty: 0, reason: null });
  });
});
