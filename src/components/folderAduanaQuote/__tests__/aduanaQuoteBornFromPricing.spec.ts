import { expect, test } from "vitest";
import { bornFromPricing } from "@/components/folderAduanaQuote/aduanaQuoteBornFromPricing";
import { savedQuote } from "./savedQuoteFixture";

const born = savedQuote({ created_from_pricing_quote_id: 77, created_from_pricing_code: "14962" });

test("a quote created from Pricing names that Pricing quote and links to it for who may open Pricing quotes", () => {
  expect(bornFromPricing(born, true)).toEqual({
    label: "Creada desde Pricing 14962",
    to: { name: "verQuote", params: { id: 77 } },
  });
});

test("without permission to open Pricing quotes it still names the Pricing quote, without a link", () => {
  expect(bornFromPricing(born, false)).toEqual({ label: "Creada desde Pricing 14962", to: undefined });
});

test("a quote typed in Aduanas, or one not saved yet, names no Pricing quote", () => {
  expect(bornFromPricing(savedQuote({ created_from_pricing_quote_id: null, created_from_pricing_code: null }), true)).toBeNull();
  expect(bornFromPricing(null, true)).toBeNull();
});
