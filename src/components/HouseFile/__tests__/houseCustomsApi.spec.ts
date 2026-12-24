import { describe, expect, it } from "vitest";
import { fillPlaceholders } from "../houseCustomsApi";

describe("fillPlaceholders", () => {
  it("replaces the house data in the template", () => {
    expect(
      fillPlaceholders("BL {nro_hbl} – {expediente} – {cliente}", { nro_hbl: "HBL-1", expediente: "2026MBL01690", cliente: "ROMELIO" })
    ).toBe("BL HBL-1 – 2026MBL01690 – ROMELIO");
  });

  it("leaves empty what the house does not have and keeps other braces", () => {
    expect(fillPlaceholders("N° {nro_hbl} {otro}", {})).toBe("N°  {otro}");
  });
});
