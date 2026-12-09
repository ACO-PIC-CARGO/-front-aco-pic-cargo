import { describe, expect, it } from "vitest";
import { fechasPorDefecto } from "@/utils/controlGastosFechas";

describe("fechasPorDefecto", () => {
  it("cubre 3 años: del 1 de enero del año pasado al 31 de diciembre del siguiente", () => {
    const year = new Date().getFullYear();
    expect(fechasPorDefecto()).toMatchObject({
      fechadisponibilidaddesde: `${year - 1}-01-01`,
      fechadisponibilidadhasta: `${year + 1}-12-31`,
    });
  });
});
