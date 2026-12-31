import { describe, expect, it } from "vitest";
import { cargas, groupByDestino, groupBySalida, matchesSearch, salidasText, sortByFecha } from "../pricingInstructivos";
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
    expect(matchesSearch(row({ destino: "TRÁFICO" }), "trafico")).toBe(true);
    expect(matchesSearch(row({}), "operaciones")).toBe(true);
    expect(matchesSearch(row({}), "  ")).toBe(true);
  });

  it("cuenta las salidas confirmadas y las que faltan", () => {
    expect(salidasText([row({ salida_confirmada: true }), row({}), row({ salida_confirmada: null })])).toEqual([
      "Confirmadas de salida: 1",
      "Por confirmar salida: 2",
    ]);
  });

  it("ordena por fecha de instructivo de menor a mayor y luego por quote", () => {
    const rows = [
      row({ id_house: 1, fecha_instructivo: "2026-12-14", salida_confirmada: true }),
      row({ id_house: 2, fecha_instructivo: "2026-12-03", quote: "10000" }),
      row({ id_house: 3, fecha_instructivo: "2026-12-03", quote: "9999" }),
    ];
    expect(sortByFecha(rows).map((item) => item.id_house)).toEqual([3, 2, 1]);
  });

  it("dice carga o cargas", () => {
    expect(cargas(1)).toBe("1 carga");
    expect(cargas(3)).toBe("3 cargas");
  });
});

describe("ganancia por mes de salida", () => {
  const summary = (rows: PricingInstructivoRow[], desde: string, hasta: string) =>
    groupBySalida(rows, desde, hasta).map((group) => [group.title, group.rows.length, group.ganancia]);

  it("con un solo mes muestra ese mes y los 2 siguientes, cruzando de año", () => {
    const rows = [
      row({ ganancia: 10 }),
      row({ fecha_etd: "2026-12-01", ganancia: "20.5" }),
      row({ fecha_etd: "2026-12-31", ganancia: 1, destino: "TRÁFICO" }),
      row({ fecha_etd: "2027-02-28", ganancia: 5 }),
    ];
    expect(summary(rows, "2026-12-01", "2026-12-31")).toEqual([
      ["Sin fecha de salida", 1, 10],
      ["Diciembre 2026", 2, 21.5],
      ["Enero 2027", 0, 0],
      ["Febrero 2027", 1, 5],
    ]);
  });

  it("junta en Otros meses lo anterior y lo posterior para que cuadre el total", () => {
    const rows = [row({ fecha_etd: "2026-11-16", ganancia: 7 }), row({ fecha_etd: "2027-03-01", ganancia: 3 })];
    expect(summary(rows, "2026-12-01", "2026-12-30").at(-1)).toEqual(["Otros meses", 2, 10]);
  });

  it("con varios meses muestra solo los filtrados", () => {
    const titles = (desde: string, hasta: string) => summary([], desde, hasta).map(([title]) => title);
    expect(titles("2026-11-15", "2026-12-02")).toEqual(["Sin fecha de salida", "Noviembre 2026", "Diciembre 2026"]);
    expect(titles("2026-01-01", "2026-12-31")).toHaveLength(13);
  });
});

describe("filtros de instructivos", () => {
  it("exige la fecha de instructivo y rangos en orden", async () => {
    const { emptyFilter, filterProblem } = await import("../pricingInstructivos");
    expect(filterProblem(emptyFilter(null, "2026-12-16"))).toMatch(/instructivo/);
    expect(filterProblem({ ...emptyFilter("2026-12-01", "2026-12-16"), etd_desde: "2026-12-10", etd_hasta: "2026-12-01" })).toMatch(/ETD/);
    expect(filterProblem(emptyFilter("2026-12-01", "2026-12-16"))).toBe("");
  });

  it("no permite más de un año en la fecha de instructivo", async () => {
    const { emptyFilter, filterProblem } = await import("../pricingInstructivos");
    expect(filterProblem(emptyFilter("2025-12-30", "2026-12-30"))).toBe("");
    expect(filterProblem(emptyFilter("2025-12-30", "2026-12-31"))).toMatch(/máximo un año/);
  });

  it("envía solo los filtros con valor y cuenta los activos sin la fecha base", async () => {
    const { activeFilters, emptyFilter, filterParams } = await import("../pricingInstructivos");
    const filter = { ...emptyFilter("2026-12-01", "2026-12-16"), id_cliente: 5, status_op: "0" as const };
    expect(filterParams(filter)).toEqual({ desde: "2026-12-01", hasta: "2026-12-16", id_cliente: 5, status_op: "0" });
    expect(activeFilters(filter)).toBe(2);
  });
});
