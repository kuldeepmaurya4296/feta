import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { couponPrice, gstBreakup } from "@/data/lookup";
import { NUMBER_FORMATS } from "@/server/db/counters";

/** Money rules over many random inputs (09-testing.md: property tests for money). */
describe("money properties", () => {
  const rupees = fc.integer({ min: 0, max: 5_000_000 });

  test("a coupon price is whole rupees between ₹0 and the offer price, and more off never costs more", () => {
    fc.assert(
      fc.property(rupees, fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (offer, a, b) => {
        const pa = couponPrice(offer, a);
        expect(Number.isInteger(pa)).toBe(true);
        expect(pa).toBeGreaterThanOrEqual(0);
        expect(pa).toBeLessThanOrEqual(offer);
        if (a <= b) expect(couponPrice(offer, b)).toBeLessThanOrEqual(pa);
        expect(couponPrice(offer, 100)).toBe(0);
        expect(couponPrice(offer, 0)).toBe(offer);
      })
    );
  });

  test("GST inside the price splits it exactly: taxable + taxes = amount paid, halves within a paisa", () => {
    fc.assert(
      fc.property(rupees, fc.integer({ min: 0, max: 28 }), fc.constantFrom("cgst_sgst" as const, "igst" as const), (amount, rate, splitType) => {
        const g = gstBreakup(amount, { ratePercent: rate, pricesIncludeGst: true, splitType });
        const sum = Math.round((g.taxable + g.cgst + g.sgst + g.igst) * 100);
        expect(sum).toBe(amount * 100);
        expect(g.total).toBe(amount);
        expect(g.taxable).toBeGreaterThanOrEqual(0);
        if (splitType === "cgst_sgst") expect(Math.abs(Math.round(g.cgst * 100) - Math.round(g.sgst * 100))).toBeLessThanOrEqual(1);
        else expect(g.cgst + g.sgst).toBe(0);
      })
    );
  });

  test("receipt and refund numbers stay within GST's 16 characters and never repeat for different counts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99_999 }), fc.integer({ min: 1, max: 99_999 }), (a, b) => {
        for (const kind of ["receipt", "refund"] as const) {
          const x = NUMBER_FORMATS[kind].format("26-27", a);
          expect(x.length).toBeLessThanOrEqual(16);
          expect(x).toMatch(/^[A-Z0-9/-]+$/);
          if (a !== b) expect(NUMBER_FORMATS[kind].format("26-27", b)).not.toBe(x);
        }
      })
    );
  });
});
