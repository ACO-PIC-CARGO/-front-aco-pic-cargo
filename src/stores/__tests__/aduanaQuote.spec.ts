import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import http from "@/api/http";
import { lineFromConcept, manualTax, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { savedQuote } from "@/components/folderAduanaQuote/__tests__/savedQuoteFixture";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { ConceptCandidate, SavedQuote } from "@/types/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

const httpMock = vi.mocked(http as unknown as (config: unknown) => Promise<{ data: unknown }>);
const VALID_UNTIL = (day: string) => `Opción 1: válida hasta el ${day}, tiempo de tránsito 35 días.`;

const candidate = (fields: Partial<ConceptCandidate> = {}): ConceptCandidate => ({
  id: "100", section_id: "1", section: "Despacho", concept: "A", multiplier_code: "1", cost: "1000", minimum: "0", use_minimum: false,
  ...fields,
});
const STORAGE = candidate({ id: "200", section_id: "2", section: "Almacén", concept: "B" });
const goodsTax = (fields: Pick<AduanaTax, "id" | "name" | "modality_id">): AduanaTax => ({
  code: fields.name, scope: "GOODS", effect: "ADD", calc: "PERCENT", rate: "6", inclusive: false, amount: null, unit: null,
  default_quantity: null, minimum: "0", sequence: 0, rate_editable: false, applies_by_default: true, suggested_nature: null,
  modality: null, regime_id: null, regime: null, base: [], in_use: false, active: true, created_at: null, updated_at: null, ...fields,
});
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
      store.header.aduana_subtype_id = 7;
      return store;
    };
    const concepts = (store: ReturnType<typeof onRoute>) => store.options[0]!.lines.map((line) => line.concept);

    /** A quote with the first subtype's concept and one typed by hand, then moved to a subtype that only has storage. */
    const movedToStorageSubtype = async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate()])).mockResolvedValueOnce(answered([STORAGE]));
      await store.syncRoute(vi.fn());
      store.startCosts();
      store.options[0]!.lines.push({ ...lineFromConcept(candidate()), concept_id: null, concept: "A mano" });
      store.header.aduana_subtype_id = 8;
      return store;
    };

    test("changing the subtype and confirming leaves only the new subtype's concepts, typed lines included", async () => {
      const store = await movedToStorageSubtype();

      expect(await store.syncRoute(async () => true)).toBeNull();

      expect(concepts(store)).toEqual(["B"]);
      expect(store.sections.map((section) => section.name)).toEqual(["Almacén"]);
    });

    test("keeping the current costs brings the previous subtype back, so the quote stays as it was and can be saved", async () => {
      const store = await movedToStorageSubtype();

      await store.syncRoute(async () => false);

      expect(store.header.aduana_subtype_id).toBe(7);
      expect(concepts(store)).toEqual(["A", "A mano"]);
      expect(store.candidates.map((item) => item.concept)).toEqual(["A"]);
      expect(store.loadedRoute).toBe(store.routeKey);
    });

    test("the first subtype of a quote with goods taxes but no lines loads its concepts without asking", async () => {
      const store = useAduanaQuoteStore();
      store.header.modality_id = 1;
      store.options = [
        { ...newOption(1, "2026-12-16"), goods_taxes: [manualTax({ name: "Tasa", effect: "ADD", calc: "FIXED", rate: null, amount: 5, components: [] }, "GOODS", 1)] },
      ];
      const confirmReload = vi.fn();
      httpMock.mockResolvedValueOnce(answered([candidate()]));
      store.header.aduana_subtype_id = 7;

      await store.syncRoute(confirmReload);

      expect(confirmReload).not.toHaveBeenCalled();
      expect(concepts(store)).toEqual(["A"]);
      expect(store.options[0]!.goods_taxes.map((tax) => tax.definition.name)).toEqual(["Tasa"]);
    });

    test("whoever confirms a new subtype is told whether its concepts bring prices or leave everything at zero", async () => {
      const priced = vi.fn().mockResolvedValue(false);
      await (await movedToStorageSubtype()).syncRoute(priced);
      expect(priced).toHaveBeenCalledWith(true);

      setActivePinia(createPinia());
      const free = onRoute();
      const atZero = vi.fn().mockResolvedValue(false);
      httpMock.mockResolvedValueOnce(answered([candidate()])).mockResolvedValueOnce(answered([{ ...STORAGE, cost: "0.00" }]));
      await free.syncRoute(vi.fn());
      free.startCosts();
      free.header.aduana_subtype_id = 8;
      await free.syncRoute(atZero);
      expect(atZero).toHaveBeenCalledWith(false);
    });

    test("another direction brings its own goods taxes without asking and keeps the ones typed by hand", async () => {
      const store = onRoute();
      const confirmReload = vi.fn().mockResolvedValue(false);
      store.setup.taxes = [goodsTax({ id: "1", name: "Ad valorem", modality_id: 1 }), goodsTax({ id: "2", name: "Derecho de salida", modality_id: 2 })];
      httpMock.mockResolvedValueOnce(answered([candidate()]));
      await store.syncRoute(confirmReload);
      store.startCosts();
      store.options[0]!.goods_taxes.push(manualTax({ name: "Tasa", effect: "ADD", calc: "FIXED", rate: null, amount: 5, components: [] }, "GOODS", 1));

      store.header.modality_id = 2;
      await store.syncRoute(confirmReload);

      expect(confirmReload).not.toHaveBeenCalled();
      expect(store.options[0]!.goods_taxes.map((tax) => tax.definition.name).sort()).toEqual(["Derecho de salida", "Tasa"]);
    });

    test("changing only the direction keeps every line and asks for no concepts", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate()]));
      await store.syncRoute(vi.fn());
      store.startCosts();
      store.options[0]!.lines.push({ ...lineFromConcept(candidate()), concept_id: null, concept: "A mano" });
      httpMock.mockClear();
      store.header.modality_id = 2;

      expect(await store.syncRoute(async () => true)).toBeNull();

      expect(httpMock).not.toHaveBeenCalled();
      expect(concepts(store)).toEqual(["A", "A mano"]);
      expect(store.loadedRoute).toBe(store.routeKey);
    });

    test("an option without costs takes the new subtype's concepts without asking", async () => {
      const store = onRoute();
      const confirmReload = vi.fn();
      httpMock.mockResolvedValueOnce(answered([])).mockResolvedValueOnce(answered([candidate()]));
      await store.syncRoute(confirmReload);
      store.startCosts();
      store.header.aduana_subtype_id = 8;

      await store.syncRoute(confirmReload);

      expect(concepts(store)).toEqual(["A"]);
      expect(confirmReload).not.toHaveBeenCalled();
    });

    test("two calls at once share one load and one question", async () => {
      const store = await movedToStorageSubtype();
      const confirmReload = vi.fn().mockResolvedValue(true);
      httpMock.mockClear();

      await Promise.all([store.syncRoute(confirmReload), store.syncRoute(confirmReload)]);

      expect(httpMock).toHaveBeenCalledTimes(1);
      expect(confirmReload).toHaveBeenCalledTimes(1);
    });

    test("a subtype changed while its concepts were loading is loaded too", async () => {
      const store = onRoute();
      httpMock
        .mockImplementationOnce(async () => {
          store.header.aduana_subtype_id = 8;
          return answered([candidate()]);
        })
        .mockResolvedValueOnce(answered([STORAGE]));

      await store.syncRoute(vi.fn());

      expect(store.loadedRoute).toBe(store.routeKey);
      expect(store.candidates.map((item) => item.concept)).toEqual(["B"]);
    });

    test("a failed load answers its message and leaves the subtype pending", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce({
        data: { estadoflag: false, mensaje: "Sin permiso", tipomensaje: "TMSGADV", data: [] },
      });

      expect(await store.syncRoute(vi.fn())).toBe("Sin permiso");
      expect(store.loadedRoute).toBeNull();
    });

    test("without an Aduanas subtype the concepts are not asked for", async () => {
      const store = onRoute();
      store.header.aduana_subtype_id = null;

      expect(await store.syncRoute(vi.fn())).toBeNull();
      expect(httpMock).not.toHaveBeenCalled();
    });

    test("the concepts are asked for by subtype only", async () => {
      const store = onRoute();
      store.header.incoterm_id = 5;
      store.header.port_destination_id = 20;
      httpMock.mockResolvedValueOnce(answered([candidate()]));

      await store.syncRoute(vi.fn());

      const [config] = httpMock.mock.calls[0] as [{ url: string; params: Record<string, unknown> }];
      expect(config.url).toContain("aduana_quote_subtype_concepts");
      expect(config.params).toEqual({ subtype_id: 7 });
    });

    test("before Costos every section starts checked, and an unchecked one stays out of the first option", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate(), STORAGE]));
      await store.syncRoute(vi.fn());

      expect([store.isSectionIncluded("Despacho"), store.isSectionIncluded(STORAGE.section)]).toEqual([true, true]);
      store.setSectionIncluded(STORAGE.section, false);
      expect(store.isSectionIncluded(STORAGE.section)).toBe(false);

      store.startCosts();
      expect(concepts(store)).toEqual(["A"]);
      expect(store.isSectionIncluded(STORAGE.section)).toBe(false);
    });

    test("another subtype starts with all its sections checked again", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate(), STORAGE]));
      await store.syncRoute(vi.fn());
      store.setSectionIncluded(STORAGE.section, false);

      store.header.aduana_subtype_id = 8;
      httpMock.mockResolvedValueOnce(answered([STORAGE]));
      await store.syncRoute(vi.fn());

      expect(store.isSectionIncluded(STORAGE.section)).toBe(true);
    });

    test("unchecking a section removes its concepts from every option, and checking adds them back", async () => {
      const store = onRoute();
      httpMock.mockResolvedValueOnce(answered([candidate(), STORAGE]));
      await store.syncRoute(vi.fn());
      store.startCosts();
      store.addOption(store.currentOption!);

      store.setSectionIncluded(STORAGE.section, false);
      expect(store.options.map((option) => option.lines.map((line) => line.concept))).toEqual([["A"], ["A"]]);

      store.setSectionIncluded(STORAGE.section, true);
      expect(store.options.map((option) => option.lines.map((line) => line.concept))).toEqual([["A", "B"], ["A", "B"]]);
    });
  });

  describe("the option on screen", () => {
    const withLine = (number: number, unit_cost: number, unit_sale: number) => ({
      ...newOption(number, "2026-11-27"),
      lines: [{ ...lineFromConcept(candidate()), unit_cost, unit_sale }],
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

  describe("list", () => {
    const filters = { from: "2026-11-04", to: "2026-12-04", status_id: null, search: " 12 ", page: 2, itemsPerPage: 25 };
    const params = () => (httpMock.mock.lastCall![0] as { params: object }).params;

    test("all quotes filter by their creation dates, without a tab view", async () => {
      httpMock.mockResolvedValue(answered([]));

      await useAduanaQuoteStore().list({ ...filters, view: "" });

      expect(params()).toEqual({ from: "2026-11-04", to: "2026-12-04", search: "12", limit: 25, offset: 25 });
    });

    test("a tab filters by its own dates and never by creation dates", async () => {
      httpMock.mockResolvedValue(answered([]));

      await useAduanaQuoteStore().list({ ...filters, view: "pending_send" });

      expect(params()).toEqual({ view: "pending_send", view_from: "2026-11-04", view_to: "2026-12-04", search: "12", limit: 25, offset: 25 });
    });

    test.each(["", "pending_send"] as const)("the status chips count with the list's filters, without its paging (view %j)", async (view) => {
      httpMock.mockResolvedValue(answered([]));
      const store = useAduanaQuoteStore();
      const shown = { ...filters, view, status_id: 3, panel: { client_id: 7, marketing_id: null, status_id: 3, pricing_user_id: 4, seller_id: null, modality_id: null, shipment_id: null, incoterm_id: null } };

      await store.list(shown);
      const { limit, offset, ...listed } = params() as Record<string, unknown>;
      await store.statusSummary(shown);

      expect([limit, offset]).toEqual([25, 25]);
      expect(params()).toEqual(listed);
    });
  });

  describe("openSaved", () => {
    const REFUSED = { data: { estadoflag: false, mensaje: "No encontramos esta cotización.", tipomensaje: "TMSGINF", data: [] } };

    /** Catalogs that no longer list what the quote uses, with defaults that a new quote would take. */
    const answerWith = (quote: SavedQuote | null) =>
      httpMock.mockImplementation(async (config) => {
        const { url } = config as { url: string };
        if (url.includes("aduana_quotes/")) return quote ? answered([{ quote }]) : REFUSED;
        if (url.includes("aduana_quote_subtype_concepts")) return answered([candidate(), STORAGE]);
        if (url.includes("aduana_quote_setup")) {
          return answered([{ subtypes: [], regimes: [{ id: 99, name: "OTRO", is_default: true }], taxes: [], notes: [], multipliers: [] }]);
        }
        if (url.includes("getQuoteStatus")) return answered([{ id: 1, name: "NUEVO", defaultstatus: 1 }]);
        if (url.includes("cargar_ejecutivo")) return answered([{ id: 5, nombrecompleto: "YO" }]);
        return answered([]);
      });

    beforeEach(() => sessionStorage.setItem("dataUser", JSON.stringify([{ id: 5, id_branch: 1 }])));

    test("loads the quote read-only, without a new quote's defaults, on its first used option", async () => {
      const store = useAduanaQuoteStore();
      answerWith(savedQuote());

      expect(await store.openSaved("50", { readonly: true })).toBeNull();

      expect(store.readonly).toBe(true);
      expect(store.header).toMatchObject({ status_id: 3, seller_id: null, regime_id: 8, client_name: "CLIENTE SA" });
      expect(store.options.map((option) => option.number)).toEqual([1, 2]);
      expect(store.currentOption!.number).toBe(2);
      expect(store.currentTotals).toMatchObject({ cost: 30, sale: 300, total: 439 });
    });

    test.each([true, false])("opening a saved quote (read-only %s) closes the notice shared with the Aduanas team", async (readonly) => {
      const store = useAduanaQuoteStore();
      answerWith(savedQuote());

      await store.openSaved("50", { readonly });

      expect(httpMock).toHaveBeenCalledWith(expect.objectContaining({ method: "put", url: expect.stringContaining("aduana_quote_notifications/quote/50/seen") }));
    });

    test("a quote that cannot be opened closes no notice", async () => {
      const store = useAduanaQuoteStore();
      answerWith(null);

      await store.openSaved("50", { readonly: true });

      expect(httpMock).not.toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining("aduana_quote_notifications") }));
    });

    test("catalog rows the quote uses stay listed with their saved names after being deactivated", async () => {
      const store = useAduanaQuoteStore();
      answerWith(savedQuote({ containers: [{ container_id: 4, name: "40 HC", quantity: 1 }], seller_id: 8, seller: "EX EMPLEADO" }));

      await store.openSaved("50", { readonly: true });

      expect(store.statuses).toContainEqual(expect.objectContaining({ id: 3, name: "COTIZADO" }));
      expect(store.people).toContainEqual(expect.objectContaining({ id: 8, nombrecompleto: "EX EMPLEADO" }));
      expect(store.people).toContainEqual(expect.objectContaining({ id: 9, nombrecompleto: "ANA PRICING" }));
      expect(store.setup.regimes).toContainEqual(expect.objectContaining({ id: 8, name: "DEFINITIVO" }));
      expect(store.portsOrigin).toContainEqual(expect.objectContaining({ id_port: 10, name: "CHINA-NINGBO" }));
      expect(store.portsDestination).toContainEqual(expect.objectContaining({ id_port: 20, name: "MEXICO-PROGRESO" }));
      expect(store.containerTypes).toContainEqual(expect.objectContaining({ id: 4, name: "40 HC" }));
      expect(store.shipment).toMatchObject({ code: "LCL", embarque: "MARÍTIMO / LCL" });
    });

    test("viewing never reloads the route's costs nor rewrites the saved notes", async () => {
      const store = useAduanaQuoteStore();
      const confirmReload = vi.fn();
      answerWith(savedQuote());
      await store.openSaved("50", { readonly: true });
      httpMock.mockClear();

      await store.syncRoute(confirmReload);
      store.ensureNotes();

      expect(httpMock).not.toHaveBeenCalled();
      expect(confirmReload).not.toHaveBeenCalled();
      expect(store.notes).toEqual({ MAIN: ["Primera", "Segunda"], INCLUDES: [], EXCLUDES: ["Almacén"] });
      expect(store.notesOutdated).toBe(false);
    });

    test("a quote that cannot be read answers its message", async () => {
      const store = useAduanaQuoteStore();
      answerWith(null);

      expect(await store.openSaved("50", { readonly: true })).toBe("No encontramos esta cotización.");
      expect(store.options).toEqual([]);
    });

    test("a new quote starts editable and empty, even if a saved one was still loading", async () => {
      const store = useAduanaQuoteStore();
      answerWith(savedQuote());
      const opening = store.openSaved("50", { readonly: true });

      store.reset();
      await opening;

      expect(store.readonly).toBe(false);
      expect(store.header.client_id).toBeNull();
      expect(store.options).toEqual([]);
    });

    describe("to edit", () => {
      const editing = async (quote = savedQuote()) => {
        const store = useAduanaQuoteStore();
        answerWith(quote);
        expect(await store.openSaved("50", { readonly: false })).toBeNull();
        return store;
      };
      const AS_GENERATED = [
        { kind: "INCLUDES" as const, text: "Despacho" },
        { kind: "INCLUDES" as const, text: "Opción 2: válida hasta el 04/12/2026." },
        { kind: "EXCLUDES" as const, text: "B" },
      ];

      test("amounts follow today's catalog, and its costs are offered without touching the quote's", async () => {
        const store = await editing();
        const confirmReload = vi.fn();
        await store.syncRoute(confirmReload);

        expect([store.readonly, store.editing]).toEqual([false, true]);
        expect(store.currentOption!.number).toBe(2);
        expect(store.currentTotals).toMatchObject({ cost: 10, sale: 100, total: 190 });
        expect(store.candidates.map((item) => item.concept)).toEqual(["A", "B"]);
        expect(store.sections.map((section) => section.name)).toEqual(["Despacho", "Almacén"]);
        expect(store.setup.subtypes).toContainEqual(expect.objectContaining({ id: 7, name: "IMPORTACIÓN MARÍTIMA" }));
        expect(store.options.flatMap((option) => option.lines.map((line) => line.concept))).toEqual(["Honorario", "Comisión"]);
        expect(confirmReload).not.toHaveBeenCalled();
      });

      test("a per-container multiplier deactivated later still charges per container", async () => {
        const quote = savedQuote({
          shipment_code: "FCL",
          containers: [{ container_id: 4, name: "40 HC", quantity: 3 }],
          multipliers: [{ code: "1", name: "40 HC", id_shipment: 2, id_container: 4, valor: 1 }],
        });

        expect((await editing(quote)).currentTotals).toMatchObject({ cost: 30, sale: 300 });
      });

      test("notes edited by the user stay as they were saved, without a warning", async () => {
        const store = await editing();

        store.options[1]!.transit_days = 20;
        store.options[1]!.transit_days = null;
        store.ensureNotes();

        expect(store.notes.MAIN).toEqual(["Primera", "Segunda"]);
        expect(store.notesOutdated).toBe(false);
      });

      test("notes still as they were generated follow later changes", async () => {
        const store = await editing(savedQuote({ notes: AS_GENERATED }));

        store.options[1]!.transit_days = 20;
        store.ensureNotes();

        expect(store.notes.INCLUDES).toEqual(["Despacho", "Opción 2: válida hasta el 04/12/2026, tiempo de tránsito 20 días."]);
      });

      test("saving updates the same quote and says which version it was opened from", async () => {
        const store = await editing();

        await store.save(true);

        expect(httpMock).toHaveBeenLastCalledWith(
          expect.objectContaining({
            method: "put",
            url: expect.stringMatching(/aduana_quotes\/50$/),
            data: expect.objectContaining({ client_id: 7, updated_at: "2026-11-20T10:00:00.123456-05:00" }),
          }),
        );
      });

      test("an approved quote is saved with the administrator who authorized the edit, and a reset forgets it", async () => {
        const store = await editing(savedQuote({ approved_at: "2026-12-06T10:00:00Z" }));
        store.approvedEditAdmin = { usuario: "admin", clave: "secreto" };

        await store.save(true);

        expect(httpMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ autorizacion: { usuario: "admin", clave: "secreto" } }) }),
        );
        store.reset();
        expect(store.approvedEditAdmin).toBeNull();
      });

      test("the note to Pricing is shown as saved and saved again with its changes", async () => {
        const store = await editing(savedQuote({ pricing_notes: "Revisar flete" }));
        expect(store.pricingNotes).toBe("Revisar flete");

        store.pricingNotes = "  Revisar flete y seguro ";
        await store.save(true);

        expect(httpMock).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ pricing_notes: "Revisar flete y seguro" }) }));
        store.reset();
        expect(store.pricingNotes).toBe("");
      });

      test.each(["aduana_quote_setup", "aduana_quote_subtype_concepts"])("without %s it is not opened, so wrong amounts are never saved", async (path) => {
        const store = useAduanaQuoteStore();
        answerWith(savedQuote());
        const answer = httpMock.getMockImplementation()!;
        httpMock.mockImplementation(async (config) =>
          (config as { url: string }).url.includes(path)
            ? { data: { estadoflag: false, mensaje: "Sin conexión", tipomensaje: "TMSGERR", data: [] } }
            : answer(config),
        );

        expect(await store.openSaved("50", { readonly: false })).toBe("Sin conexión");
        expect(store.saved).toBeNull();
      });
    });
  });
});
