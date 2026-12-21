import { describe, expect, it } from "vitest";
import { clienteVarios, monthYear, rangeText, rankClients, totalsOf, usd, yearsParam } from "../topClients";
import type { TopClientRow } from "../topClients";

const rows: TopClientRow[] = [
  { id_client: 1, client: "Comercial Lizet", document: "20111", shipments: 5, profit_pr: "999", profit_op: "100.50", last_shipment: "2025-12-03" },
  { id_client: 2, client: "Nova SAC", document: "20222", shipments: 2, profit_pr: "0", profit_op: "900", last_shipment: "2026-01-10" },
  { id_client: null, client: "Sin cliente asignado", document: "", shipments: 2, profit_pr: "10", profit_op: "-40", last_shipment: null },
];

const order = (ranked: { client: string }[]) => ranked.map((row) => row.client);

describe("Top clientes", () => {
  it("ranks by shipments, breaking ties by profit", () => {
    expect(rankClients(rows, "shipments").map((row) => [row.rank, row.client])).toEqual([
      [1, "Comercial Lizet"],
      [2, "Nova SAC"],
      [3, "Sin cliente asignado"],
    ]);
  });

  it("uses the Operaciones profit of the expense control", () => {
    expect(order(rankClients(rows, "profit"))).toEqual(["Nova SAC", "Comercial Lizet", "Sin cliente asignado"]);
  });

  it("sorts by last shipment both ways, leaving clients without date last when newest first", () => {
    expect(order(rankClients(rows, "lastShipment"))).toEqual(["Nova SAC", "Comercial Lizet", "Sin cliente asignado"]);
    expect(order(rankClients(rows, "lastShipment", "asc"))[2]).toBe("Nova SAC");
  });

  it("ranks by the Pricing profit", () => {
    expect(order(rankClients(rows, "profitPr"))).toEqual(["Comercial Lizet", "Sin cliente asignado", "Nova SAC"]);
  });

  it("Cliente Varios: Grupal with several houses, otherwise Individual", () => {
    expect(clienteVarios({ houses_master: 3 })).toBe("Grupal");
    expect(clienteVarios({ houses_master: 1 })).toBe("Individual");
    expect(clienteVarios({})).toBe("Individual");
  });

  it("adds clients, shipments and profit", () => {
    expect(totalsOf(rankClients(rows, "shipments"))).toEqual({ clients: 3, shipments: 9, profitPr: 1009, profit: 960.5 });
  });

  it("formats money, ranges and months as the mockup", () => {
    expect(usd(56160.4)).toBe("US$ 56,160.40");
    expect(usd(-31980.56)).toBe("-US$ 31,980.56");
    expect(rangeText(1, 50, 3842)).toBe("Mostrando 1 – 50 de 3,842 clientes");
    expect(rangeText(77, 50, 3842)).toBe("Mostrando 3,801 – 3,842 de 3,842 clientes");
    expect(monthYear("2025-12-03")).toBe("Dic / 2025");
    expect(monthYear("")).toBe("—");
  });

  it("sends the years in order", () => {
    expect(yearsParam([2026, 2024, 2025])).toBe("2024,2025,2026");
  });
});
