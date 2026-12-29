import { describe, expect, test, vi } from "vitest";
import Swal from "sweetalert2";
import {
  adValoremProblem,
  blockedQuoteSave,
  defaultQuoteStatus,
  hasInvalidMultiplier,
  missingCalculatorFreight,
  positiveInteger,
  quoteSaveProblem,
  servicesStepErrors,
} from "@/components/folderPricing/quoteRules";
import type { OpcionCosto } from "@/types/cotizacion";

vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

describe("positiveInteger", () => {
  test.each([1, "1", 35, "35", " 7 "])("accepts %p", (value) => {
    expect(positiveInteger(value)).toBe(true);
  });

  test.each([2.5, "2.5", 1.5, -2, "-2", 0, "0", "", null, undefined, "abc", "1e3"])(
    "rejects %p with a message",
    (value) => {
      expect(positiveInteger(value)).toEqual(expect.any(String));
    },
  );
});

describe("hasInvalidMultiplier", () => {
  const multiplicadores = [{ id: 1 }, { id: "2" }];

  test("a cost whose multiplier is in the active list is valid", () => {
    expect(hasInvalidMultiplier({ id_multiplicador: 1 }, multiplicadores)).toBe(false);
    expect(hasInvalidMultiplier({ id_multiplicador: 2 }, multiplicadores)).toBe(false);
  });

  test("a cost without a multiplier is not flagged", () => {
    expect(hasInvalidMultiplier({ id_multiplicador: "" }, multiplicadores)).toBe(false);
    expect(hasInvalidMultiplier({}, multiplicadores)).toBe(false);
  });

  test("a cost whose multiplier is missing from the active list is flagged", () => {
    expect(hasInvalidMultiplier({ id_multiplicador: 37 }, multiplicadores)).toBe(true);
  });
});

describe("quoteSaveProblem", () => {
  const opcion = (patch: Partial<OpcionCosto> = {}): OpcionCosto => ({
    nro_propuesta: 1,
    tiempo_transito: 35,
    listCostos: [{ nameservice: "FLETE", status: 1, id_multiplicador: 1 }],
    listImpuestos: [],
    listNotasQuote: [],
    ...patch,
  });

  test("a complete quote has no problem", () => {
    expect(quoteSaveProblem({ idStatus: 454, opcionCostos: [opcion()], containers: [] })).toBeNull();
  });

  test.each(["", undefined])("a quote without a status (%p) asks for one and points to the default status setting", (idStatus) => {
    const problem = quoteSaveProblem({ idStatus, opcionCostos: [opcion()], containers: [] });
    expect(problem).toContain("estado");
    expect(problem).toContain("Estados de cotizaciones");
  });

  test("names the option whose transit time is not a whole number of days", () => {
    const problem = quoteSaveProblem({
      idStatus: 454,
      opcionCostos: [opcion(), opcion({ nro_propuesta: 2, tiempo_transito: 2.5 })],
      containers: [],
    });
    expect(problem).toContain("opción 2");
    expect(problem).not.toContain("opción 1");
  });

  test.each([null, undefined, 0, "0"])("an option without a transit time (%s), as old quotes have, can be saved", (tiempo_transito) => {
    expect(quoteSaveProblem({ idStatus: 454, opcionCostos: [opcion({ tiempo_transito })], containers: [] })).toBeNull();
  });

  test.each(["2.5", -2, "", "abc", "1e3"])("a transit time of %s, which the quote cannot store, is refused", (tiempo_transito) => {
    expect(quoteSaveProblem({ idStatus: 454, opcionCostos: [opcion({ tiempo_transito })], containers: [] })).toContain("opción 1");
  });

  test("names the container whose quantity is not a positive whole number", () => {
    const problem = quoteSaveProblem({
      idStatus: 454,
      opcionCostos: [opcion()],
      containers: [
        { description: "20 ST", cantidad: 2 },
        { description: "40 HC", cantidad: 1.5 as never },
      ],
    });
    expect(problem).toContain("40 HC");
    expect(problem).not.toContain("20 ST");
  });

  test("a line whose multiplier is not active for the shipment type does not block saving", () => {
    const templateLine = { nameservice: "ADUANA EN ORIGEN", status: 1, id_multiplicador: 37 };
    expect(
      quoteSaveProblem({ idStatus: 454, opcionCostos: [opcion({ listCostos: [templateLine] })], containers: [] }),
    ).toBeNull();
  });
});

describe("defaultQuoteStatus", () => {
  const preliminar = { id: 10, name: "PRELIMINAR", status: 1 };
  const configured = { id: 20, name: "EN PROCESO", status: 1, defaultstatus: true };

  test("prefers the status the company configured as default", () => {
    expect(defaultQuoteStatus([preliminar, configured])).toBe(configured);
    expect(defaultQuoteStatus([preliminar, { ...configured, defaultstatus: "1" }])!.id).toBe(20);
    expect(defaultQuoteStatus([preliminar, { ...configured, defaultstatus: 1 }])!.id).toBe(20);
  });

  test("falls back to the first active PRELIMINAR status", () => {
    expect(
      defaultQuoteStatus([
        { id: 1, name: "COTIZADO", status: 1, defaultstatus: false },
        { id: 2, name: "Preliminar", status: 0 },
        { id: 3, name: "PRELIMINAR CLIENTE", status: 1 },
      ])!.id,
    ).toBe(3);
  });

  test("gives none when there is neither a default nor an active PRELIMINAR status", () => {
    expect(defaultQuoteStatus([{ id: 1, name: "COTIZADO", status: 1 }, { id: 2, name: "PRELIMINAR", status: 0 }])).toBeUndefined();
    expect(defaultQuoteStatus([])).toBeUndefined();
  });
});

describe("servicesStepErrors", () => {
  const complete = {
    requiresGoodsValue: true,
    amount: 1500,
    destinationTransport: true,
    idTown: 7,
    hasTowns: true,
  };

  test("no errors when the value and district are given", () => {
    expect(servicesStepErrors(complete)).toEqual({ amount: "", town: "" });
  });

  test("a missing district is reported on the district, not on the goods value", () => {
    const errors = servicesStepErrors({ ...complete, requiresGoodsValue: false, amount: "", idTown: null });
    expect(errors.amount).toBe("");
    expect(errors.town).not.toBe("");
  });

  test("the district is not required when the destination has no districts", () => {
    expect(servicesStepErrors({ ...complete, idTown: null, hasTowns: false }).town).toBe("");
  });

  test("the district is not required without destination transport", () => {
    expect(servicesStepErrors({ ...complete, destinationTransport: false, idTown: null }).town).toBe("");
  });

  test.each(["", 0, -5, null])("a goods value of %p is reported when a service needs it", (amount) => {
    expect(servicesStepErrors({ ...complete, amount }).amount).not.toBe("");
    expect(servicesStepErrors({ ...complete, amount, requiresGoodsValue: false }).amount).toBe("");
  });
});

describe("blockedQuoteSave", () => {
  const pricing = (tiempo_transito: number) => ({
    opcionCostos: [{ nro_propuesta: 1, tiempo_transito, listCostos: [], listImpuestos: [], listNotasQuote: [] }],
    datosPrincipales: { id_status: 454, containers: null },
  });

  test("lets a valid quote through without a warning", () => {
    vi.mocked(Swal.fire).mockClear();
    expect(blockedQuoteSave(pricing(30))).toBe(false);
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  test("blocks an invalid quote and tells the user what to fix", () => {
    vi.mocked(Swal.fire).mockClear();
    expect(blockedQuoteSave(pricing(2.5))).toBe(true);
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ icon: "warning", text: expect.stringContaining("opción 1") }));
  });
});

describe("missingCalculatorFreight", () => {
  test("an individual LCL quote needs the individual freight", () => {
    expect(missingCalculatorFreight({ monto_flete: "120.00" }, false, "LCL")).toBe(false);
    expect(missingCalculatorFreight({ monto_flete_grupal: "80.00" }, false, "LCL")).toBe(true);
    expect(missingCalculatorFreight({}, undefined, "LCL")).toBe(true);
  });

  test("a group LCL quote needs the group freight", () => {
    expect(missingCalculatorFreight({ monto_flete_grupal: "80.00" }, true, "LCL")).toBe(false);
    expect(missingCalculatorFreight({ monto_flete: "120.00" }, true, "LCL")).toBe(true);
  });

  test.each(["FCL", "Aéreo", undefined])("a %s quote is never told the calculator has no freight: it only has LCL freight", (code) => {
    expect(missingCalculatorFreight({}, false, code)).toBe(false);
    expect(missingCalculatorFreight({}, true, code)).toBe(false);
  });
});

describe("adValoremProblem (paso 2: exonera el Ad Valorem con Certificado de Origen)", () => {
  const conImpuestos = [{ code_service: "15", status: true }];
  const cotizacion = (advalorem: unknown, listServices = conImpuestos) =>
    ({ datosPrincipales: { advalorem } as never, listServices });

  test("without the Impuestos service it does not ask", () => {
    expect(adValoremProblem(cotizacion(null, [{ code_service: "15", status: false }]))).toBeNull();
  });
  test("with Impuestos it must be answered Sí or No", () => {
    expect(adValoremProblem(cotizacion({ exonera: null, partida: "", captura: null }))).toMatch(/Sí o No/);
  });
  test("No lets it continue", () => {
    expect(adValoremProblem(cotizacion({ exonera: false, partida: "", captura: null }))).toBeNull();
  });
  test("Sí asks for the tariff code and the SUNAT capture", () => {
    expect(adValoremProblem(cotizacion({ exonera: true, partida: " ", captura: null }))).toMatch(/partida arancelaria y la captura de SUNAT/);
    expect(adValoremProblem(cotizacion({ exonera: true, partida: "8471.30.00.00", captura: null }))).toMatch(/captura de SUNAT/);
    expect(
      adValoremProblem(cotizacion({ exonera: true, partida: "8471.30.00.00", captura: { id: 1, ruta: "x", name: "c.png" } })),
    ).toBeNull();
  });
});
