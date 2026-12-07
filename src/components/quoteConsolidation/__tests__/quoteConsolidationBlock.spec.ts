import { expect, test } from "vitest";
import type { AduanaBlock, AduanaBlockLine } from "../quoteConsolidationApi";
import { blockForPdf, blockIncomeRows, blockLineDetail, blockTaxRows, blockTotal, withoutOwnAduana } from "../quoteConsolidationBlock";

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
const COSTS = [
  { id: 1, esaduanaflag: 1 },
  { id: 2, esaduanaflag: 0 },
  { id: 3, esaduanaflag: true },
  { id: 4 },
];

test("without a block Pricing keeps its Aduana lines", () => {
  expect(withoutOwnAduana(COSTS, null)).toEqual(COSTS);
});

test("with a block Pricing's Aduana lines are left out and the rest stays", () => {
  expect(withoutOwnAduana(COSTS, block()).map((cost) => cost.id)).toEqual([2, 4]);
});

test("a quote without a block adds nothing to the total", () => {
  expect(blockTotal(null)).toBe(0);
});

test("the block adds the Aduanas total: services plus taxes", () => {
  expect(blockTotal(block())).toBe(360);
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

test("the block's concepts are income rows of the instructivo summary, without a tax of their own", () => {
  expect(blockIncomeRows(block())).toEqual([{ concepto: "Comisión", monto: 300, igv: 0, total: 300 }]);
});

test("the block's taxes are the tax rows of the instructivo summary and add up to everything Aduanas charges in taxes", () => {
  const rows = blockTaxRows(block({ concept_taxes: 9, total: 369 }));

  expect(rows.map((row) => [row.descripcion, row.monto])).toEqual([
    ["Ad Valorem (6% del CIF)", 60],
    ["Impuestos sobre servicios de aduana", 9],
  ]);
  expect(rows.every((row) => !row.base)).toBe(true);
});

test("a block whose concepts carry no tax adds no row for them", () => {
  expect(blockTaxRows(block()).map((row) => row.descripcion)).toEqual(["Ad Valorem (6% del CIF)"]);
});

test("without a block the instructivo summary gets no rows from Aduanas", () => {
  expect([blockIncomeRows(null), blockTaxRows(null)]).toEqual([[], []]);
});
