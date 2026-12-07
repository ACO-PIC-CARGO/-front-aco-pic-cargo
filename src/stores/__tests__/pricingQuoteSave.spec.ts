import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import { createAduanaQuoteFromPricing } from "@/components/folderAduanaQuote/aduanaQuoteFromPricing";
import { usePricingStore } from "@/stores/pricing";
import { CONNECTION_ERROR_MESSAGE } from "@/utils/request";
import type { Costo, OpcionCosto } from "@/types/cotizacion";
import { URL_MAIN, accepted, httpMock, rejected, respond } from "./catalogHttp";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn() }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));
vi.mock("@/components/folderAduanaQuote/aduanaQuoteFromPricing", async (original) => ({
  ...(await original<object>()),
  createAduanaQuoteFromPricing: vi.fn(),
}));

const saleFreight = (costounitario: number): Costo => ({
  nameservice: "FLETE",
  esfleteflag: 1,
  esventaflag: 1,
  status: 1,
  id_multiplicador: 1,
  costounitario,
});
const option = (nro_propuesta: number, flete: number): OpcionCosto => ({
  nro_propuesta,
  tiempo_transito: 30,
  selected: true,
  listCostos: [saleFreight(flete)],
  listImpuestos: [{ id: 2, codigo: "02", codigo01: 0, descripcion: "FLETE" }],
  listNotasQuote: [],
});

function quote() {
  const pricing = usePricingStore();
  pricing.listMultiplicador = [{ id: 1, code: 1, valor: 1 }];
  pricing.listServices = [{ id: 5, service: "IMPUESTOS", code_service: 15, status: true }];
  pricing.listShipment = [{ id: 3, code: "LCL", embarque: "LCL" }];
  pricing.datosPrincipales = { idtipocarga: 3, volumen: 2, peso: 100, amount: 1000, containers: [] };
  pricing.opcionCostos = [option(1, 100), option(2, 300)];
  pricing.totalFlete = 999;
  return pricing;
}

const sentOptions = (path: string) =>
  (httpMock.mock.calls.find(([config]) => config.url === URL_MAIN + path)![0].data as {
    opcionCostos: { nro_propuesta: number; listImpuestos: { name: string; valor: string }[] }[];
  }).opcionCostos;

describe("saving a quote", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    sessionStorage.clear();
    sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1 }]));
  });

  test("registrarQuote keeps the new quote number when the backend accepts it", async () => {
    respond({ setQuote: { ...accepted([]), insertId: 501, nro_quote: "15000-P", msg: "Cotización ingresada con el número 15000-P" } });
    const pricing = quote();

    const answer = await pricing.registrarQuote({ fullflag: false });

    expect(answer.estadoflag).toBe(true);
    expect([pricing.id, pricing.nro_quote, pricing.mensaje]).toEqual([501, "15000-P", "Cotización ingresada con el número 15000-P"]);
  });

  test.each([
    ["a refused quote", rejected("Falta el puerto de destino. Elígelo y vuelve a guardar."), "Falta el puerto de destino. Elígelo y vuelve a guardar."],
    ["a server or network failure", new Error("Network Error"), CONNECTION_ERROR_MESSAGE],
  ])("registrarQuote reports %s without a quote number", async (_, body, message) => {
    respond({ setQuote: body });
    const pricing = quote();

    const answer = await pricing.registrarQuote({ fullflag: true });

    expect(answer).toMatchObject({ estadoflag: false, mensaje: message });
    expect(pricing.nro_quote).toBe("");
  });

  test("registrarQuote saves each option's taxes with that option's own sale freight", async () => {
    respond({ setQuote: { ...accepted([]), insertId: 1, nro_quote: "1-P", msg: "ok" } });

    await quote().registrarQuote({ fullflag: false });

    expect(sentOptions("setQuote").map((o) => [o.nro_propuesta, o.listImpuestos[0]!.valor])).toEqual([
      [1, "100.00"],
      [2, "300.00"],
    ]);
  });

  test("updateQuote saves each option's taxes with that option's own sale freight", async () => {
    respond({ putQuote: accepted([]) });

    await quote().updateQuote();

    expect(sentOptions("putQuote").map((o) => [o.nro_propuesta, o.listImpuestos[0]!.valor])).toEqual([
      [1, "100.00"],
      [2, "300.00"],
    ]);
  });

  test("updateQuote tells the caller the quote was saved", async () => {
    respond({ putQuote: accepted([]) });

    expect(await quote().updateQuote()).toBe(true);
  });

  test.each([
    ["a refused update", rejected("La cotización ya fue aprobada. Pide que la reabran para editarla."), "La cotización ya fue aprobada. Pide que la reabran para editarla."],
    ["a server or network failure", new Error("Network Error"), CONNECTION_ERROR_MESSAGE],
  ])("updateQuote reports %s so nothing else runs", async (_, body, message) => {
    respond({ putQuote: body });

    expect(await quote().updateQuote()).toBe(false);
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ icon: "error", text: message }));
  });

  test("crearCarpetaOneDrive asks for the folder of the saved quote and returns its url", async () => {
    respond({ "crear-carpeta-cotizacion": accepted("https://drive/new") });
    const pricing = quote();
    pricing.id = 501;

    await expect(pricing.crearCarpetaOneDrive({ nro_quote: "15000-P", nombre: "ZEVALLOS" })).resolves.toEqual({ url: "https://drive/new", motivo: null });
    expect(httpMock.mock.calls[0]![0]).toMatchObject({
      method: "get",
      url: URL_MAIN + "crear-carpeta-cotizacion",
      params: { id_quote: 501 },
    });
  });

  test.each([
    ["refuses", { estadoflag: false, mensaje: "Las carpetas de OneDrive solo se crean en producción.", tipomensaje: "TMSGINF", data: null }, "Las carpetas de OneDrive solo se crean en producción."],
    ["fails", new Error("Network Error"), CONNECTION_ERROR_MESSAGE],
  ])("crearCarpetaOneDrive gives no url and says why when the folder service %s", async (_, answer, motivo) => {
    respond({ "crear-carpeta-cotizacion": answer });

    await expect(quote().crearCarpetaOneDrive({ id_quote: 501 })).resolves.toEqual({ url: null, motivo });
  });

  test("registrarQuotePorCambioIncoterms keeps the new quote's number only when it was saved", async () => {
    respond({ setQuote: { ...accepted([]), insertId: 610, nro_quote: "16000-P", msg: "Cotización ingresada con el número 16000-P" } });
    const pricing = quote();

    const answer = await pricing.registrarQuotePorCambioIncoterms({ listServices: pricing.listServices, opcionCostos: pricing.opcionCostos });

    expect(answer.estadoflag).toBe(true);
    expect([pricing.id, pricing.nro_quote]).toEqual([610, "16000-P"]);
  });

  test.each([
    ["a refused quote", rejected("El puerto de origen elegido no pertenece a tu empresa. Elige uno de la lista e intenta de nuevo."), "El puerto de origen elegido no pertenece a tu empresa. Elige uno de la lista e intenta de nuevo."],
    ["a server or network failure", new Error("Network Error"), CONNECTION_ERROR_MESSAGE],
  ])("registrarQuotePorCambioIncoterms reports %s and keeps the edited quote", async (_, body, message) => {
    respond({ setQuote: body });
    const pricing = quote();
    pricing.id = 77;
    pricing.nro_quote = "14779-P";

    const answer = await pricing.registrarQuotePorCambioIncoterms({ listServices: pricing.listServices, opcionCostos: pricing.opcionCostos });

    expect(answer).toMatchObject({ estadoflag: false, mensaje: message });
    expect([pricing.id, pricing.nro_quote]).toEqual([77, "14779-P"]);
  });
});

describe("the Aduanas quote of a saved Pricing quote", () => {
  const ADUANA = { id: 9, service: "ADUANA EN DESTINO", code_service: 6, status: true };
  const saved = (fields: object = {}) => ({ ...accepted([]), insertId: 501, nro_quote: "15000-P", msg: "ok", ...fields });
  const withServices = (...services: object[]) => {
    const pricing = quote();
    pricing.listServices = [...pricing.listServices, ...services];
    return pricing;
  };

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    sessionStorage.clear();
    sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1 }]));
  });

  test("a new quote with ADUANA EN DESTINO creates it with the quote's id and option 1's sale freight", async () => {
    respond({ setQuote: saved() });

    await withServices(ADUANA).registrarQuote({ fullflag: true });

    expect(createAduanaQuoteFromPricing).toHaveBeenCalledWith(501, 100);
  });

  test("an edited quote that now has the service creates it", async () => {
    respond({ putQuote: accepted([]) });
    const pricing = withServices(ADUANA);
    pricing.id = 77;

    await pricing.updateQuote();

    expect(createAduanaQuoteFromPricing).toHaveBeenCalledWith(77, 100);
  });

  test("the quote created by an incoterm change creates it from its own services and options", async () => {
    respond({ setQuote: saved({ insertId: 610 }) });

    await quote().registrarQuotePorCambioIncoterms({ listServices: [ADUANA], opcionCostos: [option(1, 250)] });

    expect(createAduanaQuoteFromPricing).toHaveBeenCalledWith(610, 250);
  });

  test.each([
    ["unchecked", [{ ...ADUANA, status: false }]],
    ["absent", []],
  ])("a quote with the service %s creates nothing", async (_case, services) => {
    respond({ setQuote: saved(), putQuote: accepted([]) });
    const pricing = withServices(...services);

    await pricing.registrarQuote({ fullflag: true });
    await pricing.updateQuote();

    expect(createAduanaQuoteFromPricing).not.toHaveBeenCalled();
  });

  test("a save the server refused creates nothing", async () => {
    respond({ setQuote: rejected("Falta el puerto de destino."), putQuote: rejected("La cotización ya fue aprobada.") });
    const pricing = withServices(ADUANA);

    await pricing.registrarQuote({ fullflag: true });
    await pricing.updateQuote();
    await pricing.registrarQuotePorCambioIncoterms({ listServices: [ADUANA], opcionCostos: [option(1, 250)] });

    expect(createAduanaQuoteFromPricing).not.toHaveBeenCalled();
  });

  test("the save answers as saved even when the Aduanas quote could not be created", async () => {
    respond({ setQuote: saved(), putQuote: accepted([]) });
    vi.mocked(createAduanaQuoteFromPricing).mockResolvedValue("failed");
    const pricing = withServices(ADUANA);

    expect((await pricing.registrarQuote({ fullflag: true })).estadoflag).toBe(true);
    expect(await pricing.updateQuote()).toBe(true);
  });

  test("the Aduanas quote exists before the save answers, so a page reload cannot cut it", async () => {
    respond({ setQuote: saved() });
    let created = false;
    vi.mocked(createAduanaQuoteFromPricing).mockImplementation(async () => {
      await Promise.resolve();
      created = true;
      return "created";
    });

    await withServices(ADUANA).registrarQuote({ fullflag: true });

    expect(created).toBe(true);
  });
});
