import { expect, test } from "vitest";
import { comparisonRow, containerRows, containersLabel } from "../quoteUpdateComparison";
import { pendingRequestedChanges } from "@/stores/quoteUpdateRequest";

const STANDARD_40 = { id_containers: 2, name: "40' Standard", cantidad: 1 };

test("LCL compares weight with the quoted value and signs the difference", () => {
  expect(comparisonRow("peso", 1100, 2200)).toEqual({ key: "peso", original: "1,100.00", requested: "2,200.00", difference: "+1,100.00", changed: true });
  expect(comparisonRow("volumen", 4.798, 4.798).changed).toBe(false);
});

test("FCL shows one row per container type, including the types added or dropped", () => {
  const rows = containerRows([STANDARD_40], [{ ...STANDARD_40, cantidad: 0 }, { id_containers: 3, name: "40' HC", cantidad: 2 }]);
  expect(rows).toEqual([
    { id_containers: 2, name: "40' Standard", original: 1, requested: 0, difference: "-1", changed: true },
    { id_containers: 3, name: "40' HC", original: 0, requested: 2, difference: "+2", changed: true },
  ]);
  expect(containersLabel([STANDARD_40, { id_containers: 3, name: "40' HC", cantidad: 0 }])).toBe("1 × 40' Standard");
});

test("saving an FCL request checks the containers instead of weight and volume", () => {
  const detail = {
    esfclflag: true,
    peso_solicitado: null,
    volumen_solicitado: null,
    monto_solicitado: 5000,
    date_end_operaciones: "2026-12-20",
    contenedores_solicitado: [{ id_containers: 3, name: "40' HC", cantidad: 2 }],
  };
  const pricing = (containers: { id?: number; id_containers?: number; cantidad?: number }[]) => ({
    datosPrincipales: { peso: 0, volumen: 0, amount: 5000, containers },
    opcionCostos: [{ selected: true, date_end: "2026-12-20" }],
  });

  expect(pendingRequestedChanges(detail, pricing([{ id: 91, id_containers: 2, cantidad: 1 }]) as never)).toEqual(["Contenedores"]);
  expect(pendingRequestedChanges(detail, pricing([{ id: 92, id_containers: 3, cantidad: 2 }]) as never)).toEqual([]);
});
