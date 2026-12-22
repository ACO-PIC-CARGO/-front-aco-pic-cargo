import { describe, expect, test } from "vitest";
import { expenseControlParts, housesOf, incomesOf, providersOf, costsOf, sectionsOf, totalsOf } from "@/utils/expenseControlParts";
import type { EgresoProveedor, HouseIngreso } from "@/types/billingEntries";

const row = (concepto: string, total_pr: number, fields = {}) => ({ concepto, total_pr, total_op: 0, section_name: null, origin: "PRICING", ...fields });
const aduana = (section_name: string | null, concepto: string, total_pr: number) => row(concepto, total_pr, { section_name, origin: "ADUANA" });
const house = (fields: object) =>
  ({ id_house: 1, origin: "PRICING", quote: "COT-900", aduana_quote: null, unified_with: null, goods_taxes: [], ingresos: [], ...fields }) as unknown as HouseIngreso;
const provider = (fields: object) => ({ nombre_proveedor: "Naviera", total_total_pr: 0, total_total_op: 0, detalle: [], ...fields }) as unknown as EgresoProveedor;

const PRICING = house({ unified_with: { quote: "COT-11-A", here: true }, total_total_pr_ingresos: 500, total_total_op_ingresos: 0, ingresos: [row("FLETE", 500)] });
const ADUANA = house({
  id_house: 2, origin: "ADUANA", quote: "COT-11-A", aduana_quote: "COT-11-A", unified_with: { quote: "COT-900", here: true },
  goods_taxes: [{ name: "Ad valorem 6%", amount: 60 }], total_total_pr_ingresos: 290, total_total_op_ingresos: 0,
  ingresos: [aduana("Aduana", "COMISIÓN", 180), aduana("Almacén", "ALMACENAJE", 110)],
});
const SHARED = provider({ total_total_pr: 420, total_total_op: 0, detalle: [row("Flete", 300), aduana("Aduana", "Comisión", 120)] });

describe("the parts of Control de Gastos", () => {
  test("a unified pair in the same expediente gives a Pricing part and an Aduanas part, each with its own money", () => {
    expect(expenseControlParts([PRICING, ADUANA], [SHARED])).toEqual([
      { origin: "PRICING", title: "Pricing · COT-900", income: { pr: 500, op: 0 }, cost: { pr: 300, op: 0 }, taxes: [] },
      { origin: "ADUANA", title: "Aduanas · COT-11-A", income: { pr: 290, op: 0 }, cost: { pr: 120, op: 0 }, taxes: [{ name: "Ad valorem 6%", amount: 60 }] },
    ]);
  });

  test("a unified quote whose pair is elsewhere, or none at all, keeps a single part with every row", () => {
    const alone = { ...ADUANA, unified_with: { quote: "COT-900", here: false, id_master: null, code_master: null } };

    expect(expenseControlParts([alone], [SHARED])).toEqual([
      { origin: undefined, title: "", income: { pr: 290, op: 0 }, cost: { pr: 420, op: 0 }, taxes: ADUANA.goods_taxes },
    ]);
  });

  test("the taxes of a house listed once per correlativo count once", () => {
    const [part] = expenseControlParts([{ ...ADUANA, unified_with: null }, { ...ADUANA, unified_with: null, id_correlativo: 2 }], []);

    expect(part!.taxes).toHaveLength(1);
  });

  test("a house that carries both quotes is in both parts, each time with its own rows", () => {
    const both = house({ aduana_quote: "COT-11-A", unified_with: { quote: "COT-11-A", here: true }, ingresos: [row("FLETE", 500), aduana("Aduana", "COMISIÓN", 180)] });

    expect(housesOf([both], "PRICING")).toEqual([both]);
    expect(housesOf([both], "ADUANA")).toEqual([both]);
    expect(incomesOf(both, "PRICING").map((income) => income.concepto)).toEqual(["FLETE"]);
    expect(incomesOf(both, "ADUANA").map((income) => income.concepto)).toEqual(["COMISIÓN"]);
    expect(expenseControlParts([both], []).map((part) => part.title)).toEqual(["Pricing · COT-900", "Aduanas · COT-11-A"]);
  });

  test("a house without incomes stays on its own side, and a provider only where it has costs", () => {
    const empty = house({ origin: "ADUANA" });
    const pricingOnly = provider({ detalle: [row("Flete", 300)] });

    expect([housesOf([empty], "ADUANA"), housesOf([empty], "PRICING")]).toEqual([[empty], []]);
    expect(providersOf([SHARED, pricingOnly], "ADUANA")).toEqual([SHARED]);
    expect(costsOf(SHARED, "ADUANA").map((cost) => cost.concepto)).toEqual(["Comisión"]);
  });
});

test("Aduanas rows are grouped by section in the quote's order, the ones without a section last, and Pricing rows keep no section", () => {
  const rows = [aduana(null, "A MANO", 5), aduana("Aduana", "COMISIÓN", 180), aduana("Almacén", "ALMACENAJE", 110), aduana("Aduana", "GASTOS", 60), row("FLETE", 500)];

  expect(sectionsOf(rows).map(({ name, rows: own }) => [name, own.map((item) => item.concepto)])).toEqual([
    [null, ["FLETE"]],
    ["Aduana", ["COMISIÓN", "GASTOS"]],
    ["Almacén", ["ALMACENAJE"]],
    ["Otros conceptos", ["A MANO"]],
  ]);
});

test("totals add amounts that arrive as text and ignore the missing ones", () => {
  expect(totalsOf([{ monto_pr: "10.50", total_pr: "12", total_op: 0 }, { monto_pr: 1, total_pr: 1, total_op: "3.25" }])).toMatchObject({
    monto_pr: 11.5, igv_pr: 0, total_pr: 13, total_op: 3.25,
  });
});
