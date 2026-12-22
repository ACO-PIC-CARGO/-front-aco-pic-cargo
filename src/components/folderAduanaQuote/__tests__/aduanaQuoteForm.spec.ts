import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import http from "@/api/http";
import ClientPickerDialog from "@/components/comun/ClientPickerDialog.vue";
import AduanaQuotePairPreview from "@/components/folderAduanaQuote/AduanaQuotePairPreview.vue";
import AduanaQuoteForm from "@/components/folderAduanaQuote/AduanaQuoteForm.vue";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { SavedQuote } from "@/types/aduanaQuote";
import { savedQuote } from "./savedQuoteFixture";

const push = vi.hoisted(() => vi.fn());
const can = vi.hoisted(() => vi.fn());
const askAdminCredentials = vi.hoisted(() => vi.fn());

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("@/router", () => ({ default: { push } }));
vi.mock("vue-router", async (original) => ({ ...(await original<object>()), useRouter: () => ({ push }), useRoute: () => ({ query: {} }) }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can, canOpen: (route: string) => can(route, "VER") }) }));
vi.mock("@/utils/adminCredentials", async (original) => ({ ...(await original<object>()), askAdminCredentials }));

const httpMock = vi.mocked(http as unknown as (config: { url: string; method?: string; data?: unknown }) => Promise<{ data: unknown }>);
const answered = (data: unknown[]) => ({ data: { estadoflag: true, mensaje: "", tipomensaje: "", data } });

let wrapper: VueWrapper | undefined;
let pairOfQuote: unknown[] = [];
let candidatesOfQuote: unknown[] = [];
let conceptsOfSubtype: unknown[] = [];

const open = async (quote: SavedQuote | null, props: { readonly?: boolean } = {}) => {
  httpMock.mockImplementation(async ({ url }) => {
    if (url.includes("aduana_quotes/")) {
      return quote
        ? answered([{ quote: structuredClone(quote) }])
        : { data: { estadoflag: false, mensaje: "No encontramos esta cotización.", tipomensaje: "TMSGINF", data: [] } };
    }
    if (url.includes("/candidates")) return answered(candidatesOfQuote);
    if (url.includes("quote_consolidation/aduana/")) return answered(pairOfQuote);
    if (url.includes("aduana_quote_subtype_concepts")) return answered(conceptsOfSubtype);
    return answered([]);
  });
  wrapper = mount(AduanaQuoteForm, {
    props: { quoteId: "50", ...props },
    global: { plugins: [createVuetify({ components, directives })] },
    attachTo: document.body,
  });
  await flushPromises();
};

const view = (quote: SavedQuote | null) => open(quote, { readonly: true });

const every = <Found extends Element>(selector: string) => [...document.querySelectorAll<Found>(selector)];

const openStep = async (title: string) => {
  every<HTMLElement>(".v-stepper-item").find((item) => item.textContent?.includes(title))!.click();
  await flushPromises();
};

const button = (text: string) => every<HTMLElement>("button").find((item) => item.textContent?.trim() === text);
const press = async (text: string) => {
  button(text)!.click();
  await flushPromises();
};
const PREVIEW = "PREVIEW COTIZACIÓN";
const NOT_NOW = { isConfirmed: false, isDenied: true };
const REQUEST = "SOLICITAR A PRICING";
const pressSaveAndRequest = async () => {
  every<HTMLElement>("button").find((item) => item.textContent?.includes("GUARDAR Y SOLICITAR"))!.click();
  await flushPromises();
};
const pricingRequests = () =>
  httpMock.mock.calls.map(([config]) => config).filter(({ method, url }) => method === "post" && url.includes("aduana_quote_pricing_request"));
const updates = () => httpMock.mock.calls.map(([config]) => config).filter(({ method, url }) => method === "put" && url.includes("aduana_quotes/"));

const openPanels = async () => {
  for (const panel of every<HTMLElement>(".v-expansion-panel-title:not(.v-expansion-panel-title--active)")) {
    panel.click();
    await flushPromises();
  }
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  pairOfQuote = [];
  candidatesOfQuote = [];
  conceptsOfSubtype = [];
  can.mockReturnValue(true);
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom takes over 40 seconds to style each auto-grow textarea against Vuetify's CSS.
  vi.spyOn(window, "getComputedStyle").mockReturnValue({ getPropertyValue: () => "0" } as unknown as CSSStyleDeclaration);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 5, id_branch: 1 }]));
  sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1, trade_name: "PIC CARGO", iso_pais: "484" }]));
  document.body.innerHTML = '<div id="quote-bar-slot"></div>';
});

afterEach(() => wrapper?.unmount());

test("a viewed quote cannot be changed or saved from any of its steps", async () => {
  await view(savedQuote());
  const store = useAduanaQuoteStore();
  const current = () => JSON.stringify([store.header, store.cargo, store.options, store.notes]);
  const opened = current();
  httpMock.mockClear();

  for (const step of ["Datos de la Carga", "Costos de la Cotización", "Comparativa", "Notas"]) {
    await openStep(step);
    await openPanels();
    const editable = every<HTMLInputElement>(
      ".v-stepper-window input:not([type=checkbox], [type=hidden]), .v-stepper-window textarea",
    ).filter((field) => !field.readOnly && !field.disabled);
    expect(editable.map((field) => field.getAttribute("aria-label") ?? field.id), step).toEqual([]);

    for (const control of every<HTMLElement>(
      ".v-stepper-window button, .v-stepper-window input, .v-stepper-window .v-icon--clickable, #quote-bar-slot button",
    )) {
      if (!control.closest(".v-expansion-panel-title") && ![PREVIEW, REQUEST].includes(control.textContent?.trim() ?? "")) control.click();
    }
    await flushPromises();
  }

  expect(current()).toBe(opened);
  expect(Swal.fire).not.toHaveBeenCalled();
  expect(every(".v-overlay--active")).toEqual([]);
  expect(httpMock.mock.calls.map(([config]) => config.url)).toEqual([]);
});

test("a viewed quote opens its preview without changing it", async () => {
  await view(savedQuote());
  const store = useAduanaQuoteStore();
  const current = () => JSON.stringify([store.header, store.cargo, store.options, store.notes]);
  const opened = current();

  vi.mocked(Swal.fire).mockResolvedValue(NOT_NOW as never);
  await openStep("Notas");
  await press(PREVIEW);
  every<HTMLElement>(".v-overlay--active label").find((label) => label.textContent === "Totales por servicios")?.click();
  await flushPromises();
  await press("Aceptar");

  expect(every(".v-overlay--active").map((overlay) => overlay.textContent).join()).toContain("CLIENTE SA");
  expect(current()).toBe(opened);
  expect(updates()).toEqual([]);
});

test("every step of a viewed quote can be opened, even with a single option", async () => {
  await view(savedQuote({ options: [savedQuote().options[1]!] }));

  await openStep("Comparativa");
  expect(document.body.textContent).toContain("AGENTE SAC");

  await openStep("Notas");
  await openPanels();
  expect(every<HTMLTextAreaElement>(".v-stepper-window textarea").map((note) => note.value)).toContain("Segunda");
});

test("a quote that cannot be opened shows why and goes back to the list", async () => {
  await view(null);

  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: "No encontramos esta cotización." }));
  expect(push).toHaveBeenCalledWith({ name: "aduanaQuoteList" });
});

describe("editing", () => {
  /** A quote with nothing left to fill in and a validity that never expires. */
  const editable = (fields: Partial<SavedQuote> = {}) =>
    savedQuote({
      seller_id: 8, seller: "VENDEDOR", freight: 0, insurance: 0,
      options: savedQuote().options.map((option) => ({ ...option, valid_until: "2999-12-31" })),
      ...fields,
    });

  test("GUARDAR updates the quote and goes back to viewing it", async () => {
    await open(editable());

    await press("GUARDAR");
    await press("SOLO GUARDAR");

    expect(updates()).toMatchObject([{ url: expect.stringMatching(/aduana_quotes\/50$/), data: { is_complete: true, client_id: 7 } }]);
    expect(push).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: 50 } });
  });

  test("a refused save stays on the form with the server's message", async () => {
    await open(editable());
    httpMock.mockResolvedValue({
      data: { estadoflag: false, mensaje: "Esta cotización cambió desde que la abriste.", tipomensaje: "TMSGADV", data: [] },
    });

    await press("GUARDAR");
    await pressSaveAndRequest();

    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: "Esta cotización cambió desde que la abriste." }));
    expect(push).not.toHaveBeenCalled();
    expect(pricingRequests()).toEqual([]);
  });

  test("saving and requesting asks Pricing once the quote is saved, then says how the request went", async () => {
    await open(editable());

    await press("GUARDAR");
    await pressSaveAndRequest();

    const changes = httpMock.mock.calls.map(([config]) => config).filter(({ method, url }) => (method === "put" || method === "post") && !url.includes("aduana_quote_notifications"));
    expect(changes.map(({ method, url }) => `${method} ${url.slice(url.indexOf("aduana_"))}`).slice(-2)).toEqual([
      "put aduana_quotes/50",
      "post aduana_quote_pricing_request/50",
    ]);
    expect(push).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: 50 } });
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ icon: "success", titleText: "Solicitud enviada" }));
  });

  test("the direction and the shipment type are locked, as in Pricing", async () => {
    await open(editable());

    const disabled = every<HTMLElement>(".v-stepper-window .v-input--disabled").map((field) => field.querySelector("label")?.textContent);
    expect(disabled).toEqual(["Sentido", "Tipo de Embarque"]);
  });

  test("the registration date is only shown, since saving never changes it", async () => {
    await open(editable());

    await openStep("Costos de la Cotización");

    const field = every<HTMLElement>(".v-input").find((item) => item.textContent?.includes("Fecha de Registro de Cotización"));
    expect(field!.querySelector("input")!.readOnly).toBe(true);
  });

  test("a saved cost names its section when edited", async () => {
    const quote = editable();
    await open(quote);
    await openStep("Costos de la Cotización");
    await openPanels();

    every<HTMLElement>('[aria-label^="Editar costo"]')[0]!.click();
    await flushPromises();

    const section = every<HTMLElement>(".v-dialog .v-select").find((field) => field.querySelector("label")?.textContent === "Sección");
    expect(section!.querySelector(".v-select__selection")!.textContent).toBe("Despacho");
  });

  test("a complete quote offers no way back to a draft", async () => {
    await open(editable());

    expect(button("Continuar")).toBeUndefined();
    await openStep("Notas");
    await openPanels();
    expect(every<HTMLTextAreaElement>(".v-stepper-window textarea").map((note) => note.value)).toContain("Segunda");
  });

  test("a draft without costs can be saved again as a draft or go on to its costs", async () => {
    await open(editable({ is_complete: false, options: [] }));

    await press("Continuar");
    await press("Guardar");

    expect(updates()).toMatchObject([{ data: { is_complete: false, options: [] } }]);
  });

  test("a sent quote unified with a Pricing quote asks for an administrator before it is edited, as any other", async () => {
    pairOfQuote = [{ pricing_quote_id: 77, pricing_code: "14779", aduana_quote_id: "50", aduana_code: "12-A", sent: true }];

    await open(editable({ approved_at: "2026-12-07T10:00:00" }));

    expect(askAdminCredentials).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: "50" } });
  });

  test("an approved quote without a pair still asks for an administrator before it is edited", async () => {
    await open(editable({ approved_at: "2026-12-07T10:00:00" }));

    expect(askAdminCredentials).toHaveBeenCalledTimes(1);
  });

  test("a complete quote with customs taxes is not saved until it says whether it is exempt from the Ad Valorem", async () => {
    await open(editable({ exonera_advalorem: null }));

    await press("GUARDAR");

    expect(updates()).toEqual([]);
    expect(Swal.fire).toHaveBeenCalledTimes(1);

    useAduanaQuoteStore().adValorem.exonera = false;
    await press("GUARDAR");
    await press("SOLO GUARDAR");

    expect(updates()).toMatchObject([{ data: { advalorem: { exonera: false } } }]);
  });

  test("the answer is asked with the customs taxes, and without it the notes are not reached from there", async () => {
    await open(editable({ exonera_advalorem: null }));
    await openStep("Costos de la Cotización");
    expect(document.body.textContent).toContain("Exonera el Ad Valorem con Certificado de Origen");

    await press("IR A NOTAS DE COSTOS");
    expect(Swal.fire).toHaveBeenCalledTimes(1);

    useAduanaQuoteStore().adValorem.exonera = false;
    await press("IR A NOTAS DE COSTOS");
    expect(every(".v-stepper-item--selected").map((item) => item.textContent)).toEqual([expect.stringContaining("Notas")]);
  });

  describe("unifying", () => {
    const PRICING = { id: "77", code: "14962", created_on: "21/12/2026", status: "COTIZADO", is_complete: null };
    const CONCEPT = {
      id: "100", section_id: "1", section: "Despacho", concept: "Honorario", multiplier_code: "1", cost: "0", minimum: "0", use_minimum: false,
    };
    const openToUnify = async (quote: SavedQuote, state: { aduana_ready: boolean; aduana_has_subtype: boolean }) => {
      candidatesOfQuote = [{ ...PRICING, ...state }];
      await open(quote);
      httpMock.mockClear();
    };
    const unify = async () => {
      await flushPromises();
      const control = wrapper!.findComponent(QuoteConsolidationControl).vm as unknown as { chosenId: string; consolidateChosen(): Promise<void> };
      control.chosenId = PRICING.id;
      await control.consolidateChosen();
      await flushPromises();
    };
    const changes = () =>
      httpMock.mock.calls
        .map(([config]) => config)
        .filter(({ method, url }) => (method === "put" || method === "post") && /aduana_quotes|quote_consolidation/.test(url))
        .map(({ method, url }) => `${method} ${url.slice(url.search(/aduana_quotes|quote_consolidation/))}`);
    const READY = { aduana_ready: true, aduana_has_subtype: true };

    describe("from the preview", () => {
      const PAIR = { pricing_quote_id: 77, pricing_code: "14962", aduana_quote_id: "50", aduana_code: "12-A", sent: false };
      const openDialogs = () => every(".v-overlay--active").map((overlay) => overlay.textContent).join();
      const REPORT_TYPE = "SELECCIÓN DE TIPO DE REPORTE";
      const asked = () =>
        vi
          .mocked(Swal.fire)
          .mock.calls.map(([options]) => options as unknown as { titleText?: string; toast?: boolean })
          .filter(({ toast }) => !toast)
          .map(({ titleText }) => titleText);
      const QUESTION = "¿Deseas unificar la cotización con Pricing?";
      const selectedStep = () => every(".v-stepper-item--selected").map((item) => item.textContent).join();

      const pressPreview = async (quote: SavedQuote, props: { readonly?: boolean } = { readonly: true }) => {
        candidatesOfQuote = [{ ...PRICING, ...READY }];
        await open(quote, props);
        await openStep("Notas");
        vi.mocked(Swal.fire).mockClear();
        httpMock.mockClear();
        await press(PREVIEW);
      };
      const unifyInDialog = async () => {
        const control = wrapper!.findAllComponents(QuoteConsolidationControl).find((item) => item.props("opensPreview"))!;
        (control.vm as unknown as { chosenId: string }).chosenId = PRICING.id;
        await flushPromises();
        every<HTMLElement>(".v-overlay--active button").find((item) => item.textContent?.trim() === "Unificar")!.click();
        await flushPromises();
      };

      test("«Por ahora no» goes on to the usual preview without unifying", async () => {
        vi.mocked(Swal.fire).mockResolvedValue(NOT_NOW as never);
        await pressPreview(editable());

        expect(asked()).toEqual([QUESTION]);
        expect(openDialogs()).toContain(REPORT_TYPE);
        expect(changes()).toEqual([]);
      });

      test("leaving the question unanswered opens nothing", async () => {
        vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false, isDenied: false } as never);
        await pressPreview(editable());

        expect(openDialogs()).toBe("");
      });

      test("«Sí, unificar» unifies in a dialog over the notes, then opens the preview of both quotes without asking again", async () => {
        await pressPreview(editable());
        expect(openDialogs()).toContain("Unificar con una cotización de Pricing");
        expect(openDialogs()).not.toContain(REPORT_TYPE);

        pairOfQuote = [PAIR];
        await unifyInDialog();

        expect(changes()).toEqual(["post quote_consolidation"]);
        expect(asked()).toEqual([QUESTION]);
        expect(openDialogs()).toContain(REPORT_TYPE);
        expect(openDialogs()).not.toContain("Unificar con una cotización de Pricing");
        expect(wrapper!.findComponent(AduanaQuotePairPreview).props("pricingQuoteId")).toBe(77);
        expect(selectedStep()).toContain("Notas");

        await openStep("Unificar Cotización");
        expect(document.querySelector(".v-stepper-window")!.textContent).toContain("Unificada con la cotización de Pricing 14962");
      });

      test("while editing, what keeps the quote from being saved closes the dialog, so the person can fix it", async () => {
        await pressPreview(editable(), {});
        useAduanaQuoteStore().header.seller_id = null;

        await unifyInDialog();

        expect(changes()).toEqual([]);
        expect(openDialogs()).toBe("");
      });

      test.each([
        ["is already unified", {}, [PAIR], true],
        ["was already sent", { approved_at: "2026-12-07T10:00:00" }, [], true],
        ["cannot be changed by this person", {}, [], false],
      ])("a quote that %s goes straight to the preview", async (_, fields, pair, mayEdit) => {
        pairOfQuote = pair;
        can.mockImplementation((_route: string, action: string) => action !== "MODIFICAR" || mayEdit);
        await pressPreview(editable(fields));

        expect(asked()).toEqual([]);
        expect(openDialogs()).toContain(REPORT_TYPE);
      });
    });

    test("what is on screen is saved first, then the quotes are unified and the person stays on the form", async () => {
      await openToUnify(editable(), READY);
      useAduanaQuoteStore().header.goods_description = "Repuestos nuevos";

      await unify();

      expect(changes()).toEqual(["put aduana_quotes/50", "post quote_consolidation"]);
      expect(updates()).toMatchObject([{ data: { is_complete: true, goods_description: "Repuestos nuevos" } }]);
      expect(push).not.toHaveBeenCalled();
    });

    test("with nothing changed there is nothing to save, so a pending request to Pricing stays open", async () => {
      await openToUnify(editable(), READY);

      await unify();

      expect(changes()).toEqual(["post quote_consolidation"]);
    });

    test("a subtype chosen but not saved yet brings its costs, and is saved with them before unifying", async () => {
      conceptsOfSubtype = [CONCEPT];
      await openToUnify(editable({ is_complete: false, aduana_subtype_id: null, aduana_subtype: null, options: [] }), {
        aduana_ready: false,
        aduana_has_subtype: false,
      });
      useAduanaQuoteStore().header.aduana_subtype_id = 7;

      await unify();

      expect(changes()).toEqual(["put aduana_quotes/50", "post quote_consolidation"]);
      expect(updates()).toMatchObject([
        { data: { is_complete: true, aduana_subtype_id: 7, options: [{ selected: true, lines: [{ concept: "Honorario" }] }] } },
      ]);
    });

    test("something missing on screen stops it before saving", async () => {
      await openToUnify(editable(), READY);
      useAduanaQuoteStore().options.forEach((option) => (option.valid_until = "2020-01-01"));

      await unify();

      expect(changes()).toEqual([]);
      expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("vigencia") }));
    });

    test("a refused save does not unify", async () => {
      await openToUnify(editable(), READY);
      useAduanaQuoteStore().header.goods_description = "Repuestos nuevos";
      httpMock.mockResolvedValue({ data: { estadoflag: false, mensaje: "Esta cotización cambió desde que la abriste.", tipomensaje: "TMSGADV", data: [] } });

      await unify();

      expect(changes()).toEqual(["put aduana_quotes/50"]);
      expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: "Esta cotización cambió desde que la abriste." }));
    });

    test("without a subtype on screen either, it only says what is missing", async () => {
      await openToUnify(editable({ is_complete: false, aduana_subtype_id: null, aduana_subtype: null, options: [] }), {
        aduana_ready: false,
        aduana_has_subtype: false,
      });

      await unify();

      expect(changes()).toEqual([]);
      expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ titleText: "No se puede unificar" }));
    });

    test("saving again after unifying starts from the last saved version, so it is not refused as outdated", async () => {
      const quote = editable({ updated_at: "2026-12-22T10:00:00" });
      await openToUnify(quote, READY);
      useAduanaQuoteStore().header.goods_description = "Repuestos nuevos";
      quote.updated_at = "2026-12-22T11:00:00";
      quote.goods_description = "Repuestos nuevos";

      await unify();
      await press("GUARDAR");
      await press("SOLO GUARDAR");

      expect(updates().map(({ data }) => (data as { updated_at: string }).updated_at)).toEqual(["2026-12-22T10:00:00", "2026-12-22T11:00:00"]);
    });
  });

  test.each([
    ["a unified quote keeps its client: the notice says to undo the unification first", true],
    ["a quote on its own can change its client", false],
  ])("%s", async (_, unified) => {
    pairOfQuote = unified ? [{ pricing_quote_id: 77, pricing_code: "14779", aduana_quote_id: "50", aduana_code: "12-A", sent: false }] : [];
    await open(editable());

    every<HTMLElement>(".v-text-field").find((field) => field.querySelector("label")?.textContent === "Nombre del cliente")!
      .querySelector("input")!.click();
    await flushPromises();

    expect(wrapper!.findComponent(ClientPickerDialog).props("modelValue")).toBe(!unified);
    expect(vi.mocked(Swal.fire).mock.calls.map(([options]) => (options as unknown as { titleText?: string }).titleText)).toEqual(
      unified ? ["No se puede cambiar el cliente"] : [],
    );
  });

  test("without permission to edit, the edit address only shows the quote", async () => {
    can.mockImplementation((screen: string, action: string) => screen === "aduanaQuoteList" && action === "VER");

    await open(editable());

    expect(useAduanaQuoteStore().readonly).toBe(true);
    expect(button("GUARDAR")).toBeUndefined();
  });
});
