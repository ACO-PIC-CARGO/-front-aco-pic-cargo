import { expect, test } from "vitest";
import type { AduanaBlock, AduanaBlockLine } from "../quoteConsolidationApi";
import { blockForPdf, blockLineDetail, blockTotal, countedCosts, freightAndAduanaTotal } from "../quoteConsolidationBlock";

const format = (value: number) => `$${value}`;
const line = (fields: Partial<AduanaBlockLine> = {}): AduanaBlockLine => ({
  concept: "Comisión", quantity: 2, unit_sale: 150, sale_total: 300, multiplier_code: "1", ...fields,
});
const block = (fields: Partial<AduanaBlock> = {}): AduanaBlock => ({
  option_number: 1,
  valid_until: "2026-12-31",
  sections: [{ name: "Agenciamiento", total: 300, lines: [line()] }],
  sale: 300,
  concept_taxes: 0,
  taxes: [{ name: "Ad Valorem", formula: "6% del CIF", amount: 60 }],
  goods_taxes: 60,
  total: 360,
  ...fields,
});
test("a quote without a block adds nothing to the total", () => {
  expect(blockTotal(null)).toBe(0);
});

test("the block adds the Aduanas total: services plus taxes", () => {
  expect(blockTotal(block())).toBe(360);
});

test("freight and Aduanas services add up with their own taxes, never with the goods taxes", () => {
  expect(freightAndAduanaTotal(block({ concept_taxes: 54, total: 414 }), 200, 36)).toBe(200 + 36 + 300 + 54);
  expect(freightAndAduanaTotal(null, 200, 36)).toBeNull();
});

test("a percent charge shows its rate", () => {
  expect(blockLineDetail(line({ multiplier_code: "5", unit_sale: 12 }), format)).toBe("12%");
});

test("any other charge shows quantity and unit price", () => {
  expect(blockLineDetail(line(), format)).toBe("2 × $150");
});

test("a quote without a block sends no Aduana block to the PDF", () => {
  expect(blockForPdf(null, "45-A", format)).toBeNull();
});

test("the PDF block carries every amount formatted", () => {
  expect(blockForPdf(block(), "45-A", format)).toEqual({
    code: "45-A",
    sections: [{ name: "Agenciamiento", total: "$300", lines: [{ name: "Comisión", detalle: "2 × $150", valor: "$300" }] }],
    totalServicios: "$300",
    taxes: [{ name: "Ad Valorem", formula: "6% del CIF", valor: "$60" }],
    totalImpuestos: "$60",
    impuestosConceptos: null,
    total: "$360",
  });
});

test("taxes charged on the concepts travel to the PDF only when there are any", () => {
  expect(blockForPdf(block({ concept_taxes: 54, total: 414 }), "45-A", format)?.impuestosConceptos).toBe("$54");
});

/** A cost names its service by code; its group can differ from the checkbox's (GASTOS LOCALES NAVIEROS vs COLOADER). */
const SERVICES = [
  { code_service: 4, id_groupservices: 4, status: 1 },
  { code_service: 5, id_groupservices: 57, status: 0 },
  { code_service: 7, id_groupservices: 7, status: false },
];
const COSTS = [
  { id: 1, code_service: "4", id_groupservices: 4 },
  { id: 2, code_service: "5", id_groupservices: 5 },
  { id: 3, code_service: "7", id_groupservices: 9 },
  { id: 4 },
];

test("while unified, the costs of an unchecked service do not count and the rest, typed ones too, do", () => {
  expect(countedCosts(COSTS, SERVICES, true).map((cost) => cost.id)).toEqual([1, 4]);
});

test("a quote that is not unified counts every cost, as before", () => {
  expect(countedCosts(COSTS, SERVICES, false)).toEqual(COSTS);
});
