import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import http from "@/api/http";
import { lineFromCandidate, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { CostCandidate } from "@/types/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

const httpMock = vi.mocked(http as unknown as (config: unknown) => Promise<{ data: unknown }>);
const VALID_UNTIL = (day: string) => `Opción 1: válida hasta el ${day}, tiempo de tránsito 35 días.`;

const candidate = (fields: Partial<CostCandidate> = {}): CostCandidate => ({
  id: "100", service_id: "1", service: "Despacho", service_position: 1, concept: "A", billing_nature: "AGENT_FEE",
  provider_id: null, provider: null, basis: "QUANTITY", multiplier_code: null, quantity_unit: "trámite", default_quantity: "1",
  included_lines: null, cost: "0", sale: "1000", minimum: "0", use_minimum: false, preloaded: true, tax_ids: [],
  ...fields,
});
const STORAGE = candidate({ id: "200", service_id: "2", service: "Almacén", service_position: 2, concept: "B" });
const answered = (data: unknown[]) => ({ data: { estadoflag: true, mensaje: "", tipomensaje: "", data } });

describe("aduanaQuote store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
    sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1 }]));
  });

  describe("syncRoute", () => {
    const onRoute = () => {
      const store = useAduanaQuoteStore();
      store.header.modality_id = 1;
      store.header.shipment_id = 3;
      return store;
    };
    const concepts = (store: ReturnType<typeof onRoute>) => store.options[0]!.lines.map((line) => line.concept);
    const services = (store: ReturnType<typeof onRoute>) => store.services.map((service) => [service.name, service.included]);

    /** A quote with the first route's cost, then moved to a route that only offers storage. */
    const movedToStorageRoute = async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate()])).mockResolvedValueOnce(answered([STORAGE]));
      await store.syncRoute(vi.fn());
      store.startCosts();
      store.header.regime_id = 6;
      return store;
    };

    test("reloading swaps the catalog costs and drops the old route's services", async () => {
      const store = await movedToStorageRoute();

      expect(await store.syncRoute(async () => true)).toBeNull();

      expect(concepts(store)).toEqual(["B"]);
      expect(services(store)).toEqual([["Almacén", true]]);
    });

    test("keeping the current costs leaves them alone and does not check services without costs", async () => {
      const store = await movedToStorageRoute();

      await store.syncRoute(async () => false);

      expect(concepts(store)).toEqual(["A"]);
      expect(services(store)).toEqual([["Despacho", true], ["Almacén", false]]);
    });

    test("an option without costs takes the new route's costs without asking", async () => {
      const store = onRoute();
      const confirmReload = vi.fn();
      httpMock.mockResolvedValueOnce(answered([])).mockResolvedValueOnce(answered([candidate()]));
      await store.syncRoute(confirmReload);
      store.startCosts();
      store.header.regime_id = 6;

      await store.syncRoute(confirmReload);

      expect(concepts(store)).toEqual(["A"]);
      expect(confirmReload).not.toHaveBeenCalled();
    });

    test("two calls at once share one load and one question", async () => {
      const store = await movedToStorageRoute();
      const confirmReload = vi.fn().mockResolvedValue(true);
      httpMock.mockClear();

      await Promise.all([store.syncRoute(confirmReload), store.syncRoute(confirmReload)]);

      expect(httpMock).toHaveBeenCalledTimes(1);
      expect(confirmReload).toHaveBeenCalledTimes(1);
    });

    test("a route changed while its costs were loading is loaded too", async () => {
      const store = onRoute();
      httpMock
        .mockImplementationOnce(async () => {
          store.header.regime_id = 6;
          return answered([candidate()]);
        })
        .mockResolvedValueOnce(answered([STORAGE]));

      await store.syncRoute(vi.fn());

      expect(store.loadedRoute).toBe(store.routeKey);
      expect(services(store)).toEqual([["Almacén", true]]);
    });

    test("a failed load answers its message and leaves the route pending", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce({
        data: { estadoflag: false, mensaje: "Sin permiso", tipomensaje: "TMSGADV", data: [] },
      });

      expect(await store.syncRoute(vi.fn())).toBe("Sin permiso");
      expect(store.loadedRoute).toBeNull();
    });
  });

  describe("the option on screen", () => {
    const withLine = (number: number, unit_cost: number, unit_sale: number) => ({
      ...newOption(number, "2026-11-27"),
      lines: [{ ...lineFromCandidate(candidate(), []), unit_cost, unit_sale }],
    });

    test("a new option is shown, and removing it goes back to the one before it", () => {
      const store = useAduanaQuoteStore();
      store.options = [newOption(1, "2026-11-27")];

      store.addOption(store.currentOption!);
      store.addOption(store.currentOption!);
      expect(store.currentOption!.number).toBe(3);

      store.removeOption(3);
      expect(store.currentOption!.number).toBe(2);
      store.removeOption(1);
      expect(store.currentOption!.number).toBe(2);
    });

    test("the client sale only shows the options marked as used", () => {
      const store = useAduanaQuoteStore();
      store.options = [newOption(1, "2026-11-27"), newOption(2, "2026-11-27")];
      store.currentNumber = 2;
      expect(store.currentOption!.number).toBe(2);

      store.selling = true;
      expect(store.currentOption!.number).toBe(1);
    });

    test("the bar color follows that option's profit and starts red without options", () => {
      const store = useAduanaQuoteStore();
      expect(store.barColor).toBe("red");

      store.options = [withLine(1, 100, 150), withLine(2, 100, 60)];
      expect(store.barColor).toBe("success");
      store.currentNumber = 2;
      expect(store.barColor).toBe("error");
    });

    test("starting another quote leaves the sale view", () => {
      const store = useAduanaQuoteStore();
      store.options = [newOption(1, "2026-11-27"), newOption(2, "2026-11-27")];
      store.currentNumber = 2;
      store.selling = true;

      store.reset();
      store.startCosts();

      expect(store.selling).toBe(false);
      expect(store.currentOption!.number).toBe(1);
    });
  });

  test("a catalog service added by hand survives a route change without costs", async () => {
    const store = useAduanaQuoteStore();
    store.header.modality_id = 1;
    store.header.shipment_id = 3;
    store.setup.services = [{ id: 9, name: "Peritaje", position: 9 }];
    httpMock.mockResolvedValue(answered([candidate()]));
    store.includeService(9);

    await store.syncRoute(vi.fn());

    expect(store.services.map((service) => [service.name, service.included])).toEqual([["Despacho", true], ["Peritaje", true]]);
  });

  test("a person with several users appears once in the staff list", async () => {
    httpMock.mockImplementation(async (config) =>
      answered(
        (config as { url: string }).url.endsWith("cargar_ejecutivo")
          ? [{ id: 7, nombrecompleto: "ANA" }, { id: 7, nombrecompleto: "ANA" }, { id: 8, nombrecompleto: "LUIS" }]
          : [],
      ),
    );
    const store = useAduanaQuoteStore();

    await store.loadCatalogs();

    expect(store.people.map((person) => person.nombrecompleto)).toEqual(["ANA", "LUIS"]);
  });

  describe("the seller", () => {
    const loadPeople = async (sellerId: string | null = null) => {
      sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, id: 8 }]));
      httpMock.mockImplementation(async (config) =>
        answered(
          (config as { url: string }).url.endsWith("cargar_ejecutivo")
            ? [{ id: "7", nombrecompleto: "ANA" }, { id: "8", nombrecompleto: "LUIS" }]
            : [],
        ),
      );
      const store = useAduanaQuoteStore();
      store.header.seller_id = sellerId;
      await store.loadCatalogs();
      return store.header;
    };

    test("starts as the person signed in, and the Pricing user starts empty", async () => {
      expect(await loadPeople()).toMatchObject({ seller_id: "8", pricing_user_id: null });
    });

    test("already chosen is kept", async () => {
      expect((await loadPeople("7")).seller_id).toBe("7");
    });

    test("stays empty when the person signed in is not on the staff list", async () => {
      sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, id: 99 }]));
      httpMock.mockImplementation(async (config) =>
        answered((config as { url: string }).url.endsWith("cargar_ejecutivo") ? [{ id: "7", nombrecompleto: "ANA" }] : []),
      );
      const store = useAduanaQuoteStore();

      await store.loadCatalogs();

      expect(store.header.seller_id).toBeNull();
    });
  });

  test("untouched notes follow later option changes; edited notes are flagged when they fall behind", () => {
    const store = useAduanaQuoteStore();
    store.options = [newOption(1, "2026-11-27")];
    store.ensureNotes();
    store.options[0]!.valid_until = "2026-12-10";
    store.ensureNotes();

    expect(store.notes.INCLUDES).toContain(VALID_UNTIL("10/12/2026"));
    expect(store.notesOutdated).toBe(false);

    store.notesTouched = true;
    store.options[0]!.valid_until = "2026-12-15";
    expect(store.notesOutdated).toBe(true);

    store.resetNotes();
    expect(store.notes.INCLUDES).toContain(VALID_UNTIL("15/12/2026"));
    expect(store.notesOutdated).toBe(false);
  });

  test("a second save while the first is still on its way reuses it, so one quote is created", async () => {
    let answer: (value: { data: unknown }) => void = () => {};
    httpMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const store = useAduanaQuoteStore();

    const first = store.save(false);
    const second = store.save(false);
    answer({ data: { estadoflag: true, mensaje: "Borrador 1 guardado.", tipomensaje: "TMSGSUC", data: [{ id: 1, number: 1 }] } });

    expect(await second).toBe(await first);
    expect(httpMock).toHaveBeenCalledTimes(1);
  });
});
