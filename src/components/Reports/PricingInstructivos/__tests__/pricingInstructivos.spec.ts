import { describe, expect, it } from "vitest";
import { cargas, groupByDestino, matchesSearch, salidasText } from "../pricingInstructivos";
import type { PricingInstructivoRow } from "../pricingInstructivos";

const row = (overrides: Partial<PricingInstructivoRow>): PricingInstructivoRow => ({
  id_house: 1,
  id_quote: 1,
  destino: "OPERATIVO",
  fecha_instructivo: "2026-12-15",
  quote: "16485",
  expediente: "2026-01778",
  house: "2026HBL002831",
  cliente: "Óscar Pérez",
  vendedor: "Yael Urbano",
  sentido: "Importación",
  tipo: "LCL",
  subtipo: "Grupal",
  ganancia: "100.50",
  id_master: null,
  master_branch: null,
  nro_mbl: null,
  fecha_etd: null,
  salida_confirmada: false,
  ...overrides,
});

describe("pricingInstructivos", () => {
  it("pone primero Operativo y luego Tráfico, con su ganancia", () => {
    const groups = groupByDestino([
      row({ id_house: 1, destino: "TRÁFICO", ganancia: -20 }),
      row({ id_house: 2, ganancia: "100.50" }),
      row({ id_house: 3, ganancia: 9.5 }),
    ]);
    expect(groups.map((group) => [group.destino, group.rows.length, group.ganancia])).toEqual([
      ["OPERATIVO", 2, 110],
      ["TRÁFICO", 1, -20],
    ]);
  });

  it("busca sin tildes ni mayúsculas en todas las palabras", () => {
    expect(matchesSearch(row({}), "oscar yael")).toBe(true);
    expect(matchesSearch(row({}), "TR-00")).toBe(false);
    expect(matchesSearch(row({}), "  ")).toBe(true);
  });

  it("cuenta las salidas confirmadas y las que faltan", () => {
    expect(salidasText([row({ salida_confirmada: true }), row({}), row({ salida_confirmada: null })])).toEqual([
      "Confirmadas de salida: 1",
      "Por confirmar salida: 2",
    ]);
  });

  it("dice carga o cargas", () => {
    expect(cargas(1)).toBe("1 carga");
    expect(cargas(3)).toBe("3 cargas");
  });
});

describe("filtros de instructivos", () => {
  it("exige la fecha de instructivo y rangos en orden", async () => {
    const { emptyFilter, filterProblem } = await import("../pricingInstructivos");
    expect(filterProblem(emptyFilter(null, "2026-12-16"))).toMatch(/instructivo/);
    expect(filterProblem({ ...emptyFilter("2026-12-01", "2026-12-16"), etd_desde: "2026-12-10", etd_hasta: "2026-12-01" })).toMatch(/ETD/);
    expect(filterProblem(emptyFilter("2026-12-01", "2026-12-16"))).toBe("");
  });

  it("envía solo los filtros con valor y cuenta los activos sin la fecha base", async () => {
    const { activeFilters, emptyFilter, filterParams } = await import("../pricingInstructivos");
    const filter = { ...emptyFilter("2026-12-01", "2026-12-16"), id_cliente: 5, status_op: "0" as const };
    expect(filterParams(filter)).toEqual({ desde: "2026-12-01", hasta: "2026-12-16", id_cliente: 5, status_op: "0" });
    expect(activeFilters(filter)).toBe(2);
  });
});
