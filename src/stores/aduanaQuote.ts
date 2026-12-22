import type { AdminCredentials } from "@/types/seguridad";
import { withAuthorization } from "@/utils/adminCredentials";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import moment from "moment";
import { goodsTaxesFor } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { isFcl } from "@/components/folderAduanaQuote/aduanaQuoteCargo";
import { markAduanaQuoteNoticeSeenForQuote } from "@/components/folderAduanaQuote/aduanaQuoteFlowApi";
import { profitColor } from "@/components/folderAduanaQuote/aduanaQuoteFormat";
import {
  conceptLines,
  copyOption,
  firstOption,
  optionTotals,
  reloadGoodsTaxes,
  sectionsOf,
  sectionChecked,
  toggleSection,
  withoutOption,
  type LineContext,
} from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { defaultNotes } from "@/components/folderAduanaQuote/aduanaQuoteNotes";
import { quotePayload, unansweredAdValorem } from "@/components/folderAduanaQuote/aduanaQuotePayload";
import { stateFromSaved, withLiveAmounts } from "@/components/folderAduanaQuote/aduanaQuoteSaved";
import { multiplierFor, toNumber } from "@/components/folderAduanaQuote/aduanaQuoteQuantity";
import { routeKeyOf } from "@/components/folderAduanaQuote/aduanaQuoteRules";
import type { ApiResponse } from "@/types/api";
import type { Marketing, Modalidad, TipoContenedor } from "@/types/catalogos";
import type { EjecutivoCotizacion, EstadoCotizacion, Incoterm, Puerto, TipoCarga } from "@/types/cotizacion";
import type {
  AduanaQuoteListFilters,
  AduanaQuoteListRow,
  AduanaQuoteStatusCount,
  AduanaQuoteSetup,
  ConceptCandidate,
  Id,
  QuoteCargo,
  QuoteHeader,
  QuoteNotes,
  QuoteOption,
  SavedQuote,
} from "@/types/aduanaQuote";
import { latestRequestTracker } from "@/utils/latestRequest";
import { hasFailed, request, rowsOf } from "@/utils/request";
import { sessionBranchId, sessionUser } from "@/utils/sesion";
import { listActiveQuotePriorities, type QuotePriority } from "@/views/Configuracion/Pricing/quotePriorityApi";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;
const SELLERS_MODULE = 6;

const emptySetup = (): AduanaQuoteSetup => ({ subtypes: [], regimes: [], taxes: [], notes: [], multipliers: [] });
const emptyHeader = (): QuoteHeader => ({
  status_id: null,
  priority_id: null,
  marketing_id: null,
  client_id: null,
  client_name: "",
  client_phone: "",
  seller_id: null,
  pricing_user_id: null,
  modality_id: null,
  shipment_id: null,
  shipment_subtype_id: null,
  aduana_subtype_id: null,
  incoterm_id: null,
  regime_id: null,
  port_origin_id: null,
  port_destination_id: null,
  dangerous_goods: null,
  goods_description: "",
  supplier_name: "",
  supplier_phone: "",
  supplier_address: "",
});
const emptyCargo = (): QuoteCargo => ({
  containers: [],
  packages: null,
  weight_kg: null,
  volume_m3: null,
  fob: null,
  freight: null,
  insurance: null,
});
const emptyNotes = (): QuoteNotes => ({ MAIN: [], INCLUDES: [], EXCLUDES: [] });
const today = () => moment().format("YYYY-MM-DD");
const sameId = (a: Id | null, b: Id | null) => String(a) === String(b);

/** Asks before another subtype replaces the quote's costs; `bringsPrices` is false when all of them would be zero. */
type ConfirmSubtypeChange = (bringsPrices: boolean) => Promise<boolean>;

/** A saved quote may use a catalog row that was deactivated later, so it stays listed with its saved name. */
const withUsed = <Option extends object>(options: Option[], key: keyof Option & string, used: { [Field in keyof Option]?: unknown }) =>
  used[key] === null || options.some((option) => String(option[key]) === String(used[key])) ? options : [...options, used as Option];

export const useAduanaQuoteStore = defineStore("aduanaQuote", () => {
  const setup = ref<AduanaQuoteSetup>(emptySetup());
  const marketing = ref<Marketing[]>([]);
  const statuses = ref<EstadoCotizacion[]>([]);
  const people = ref<EjecutivoCotizacion[]>([]);
  const modalities = ref<Modalidad[]>([]);
  const shipments = ref<TipoCarga[]>([]);
  const incoterms = ref<Incoterm[]>([]);
  const containerTypes = ref<TipoContenedor[]>([]);
  const priorities = ref<QuotePriority[]>([]);
  const portsOrigin = ref<Puerto[]>([]);
  const portsDestination = ref<Puerto[]>([]);

  const header = ref<QuoteHeader>(emptyHeader());
  const cargo = ref<QuoteCargo>(emptyCargo());
  const candidates = ref<ConceptCandidate[]>([]);
  /** Sections unchecked before Costos has an option; the first option leaves their concepts out. */
  const excludedSections = ref<string[]>([]);
  const options = ref<QuoteOption[]>([]);
  const notes = ref<QuoteNotes>(emptyNotes());
  const notesTouched = ref(false);
  const pricingNotes = ref("");
  const adValorem = ref(unansweredAdValorem());
  /** The generated notes the current ones started from, to tell when edited notes fall behind the quote. */
  const notesBase = ref("");
  /** The subtype whose concepts and the direction whose goods taxes the quote holds now. */
  const loaded = ref<Pick<QuoteHeader, "aduana_subtype_id" | "modality_id"> | null>(null);
  const loadedRoute = computed(() => (loaded.value ? routeKeyOf(loaded.value) : null));
  const loadingCosts = ref(false);
  const currentNumber = ref(1);
  /** The client sale view, which only shows the options marked as used. */
  const selling = ref(false);
  /** The saved quote on screen; null for a new one. */
  const saved = ref<SavedQuote | null>(null);
  const readonly = ref(false);
  const editing = computed(() => saved.value !== null && !readonly.value);
  /** What the server holds of the quote being edited, to tell whether the screen has something left to save. */
  let savedPayload = "";
  let pendingSync: Promise<string | null> | null = null;
  let pendingSave: Promise<ApiResponse<{ id: Id; number: number }[]>> | null = null;

  const shipment = computed(() => shipments.value.find((item) => String(item.id) === String(header.value.shipment_id)) ?? null);
  const fcl = computed(() => isFcl(shipment.value));
  const context = computed<LineContext>(() => ({
    cargo: cargo.value,
    multipliers: setup.value.multipliers,
    shipmentId: header.value.shipment_id,
  }));
  const goodsTaxes = computed(() => goodsTaxesFor(setup.value.taxes, header.value.modality_id));
  const usedOptions = computed(() => options.value.filter((option) => option.selected));
  const currentOption = computed(() => {
    const shown = selling.value ? usedOptions.value : options.value;
    return shown.find((option) => option.number === currentNumber.value) ?? shown[0] ?? null;
  });
  const currentTotals = computed(() => (currentOption.value ? optionTotals(currentOption.value, context.value) : null));
  const barColor = computed(() => profitColor(currentTotals.value?.profit ?? 0));
  const sections = computed(() => sectionsOf(candidates.value, options.value));
  const routeKey = computed(() => routeKeyOf(header.value));
  const routeReady = computed(() => header.value.aduana_subtype_id !== null && header.value.modality_id !== null);
  const notesOutdated = computed(
    () =>
      notesTouched.value &&
      JSON.stringify(defaultNotes(candidates.value, setup.value.notes, options.value)) !== notesBase.value,
  );

  const withSavedPort = (ports: Puerto[], kind: "origin" | "destination", quote: SavedQuote) =>
    withUsed(
      ports,
      "id_port",
      kind === "origin"
        ? { id_port: quote.port_origin_id, name: quote.port_origin }
        : { id_port: quote.port_destination_id, name: quote.port_destination },
    );

  const startOpening = latestRequestTracker();
  const startPortOrigin = latestRequestTracker();
  const startPortDestination = latestRequestTracker();
  /** The administrator who authorized editing an approved quote; sent with its save, as Pricing does. */
  const approvedEditAdmin = ref<AdminCredentials | null>(null);

  const post = <Row>(path: string, data: object = { id_branch: sessionBranchId() }) =>
    request<Row>({ method: "post", url: url(path), headers: JSON_HEADERS, data });

  function reset() {
    startOpening();
    saved.value = null;
    approvedEditAdmin.value = null;
    readonly.value = false;
    header.value = emptyHeader();
    cargo.value = emptyCargo();
    candidates.value = [];
    excludedSections.value = [];
    options.value = [];
    notes.value = emptyNotes();
    notesTouched.value = false;
    notesBase.value = "";
    pricingNotes.value = "";
    adValorem.value = unansweredAdValorem();
    loaded.value = null;
    currentNumber.value = 1;
    selling.value = false;
  }

  async function loadStatuses() {
    const answer = await post<EstadoCotizacion>("getQuoteStatus", {});
    statuses.value = rowsOf(answer);
    return answer;
  }

  /** Every catalog the screen needs; the setup answer decides whether the screen can quote. */
  async function loadCatalogs() {
    const [setupAnswer, marketingAnswer, , peopleAnswer, modalityAnswer, shipmentAnswer, incotermAnswer, containerAnswer, priorityAnswer] =
      await Promise.all([
        request<AduanaQuoteSetup>({ method: "get", url: url("aduana_quote_setup"), headers: JSON_HEADERS }),
        post<Marketing>("getMarketingList", {}),
        loadStatuses(),
        request<EjecutivoCotizacion>({
          method: "get",
          url: url("cargar_ejecutivo"),
          headers: JSON_HEADERS,
          params: { id_branch: sessionBranchId(), id_module: SELLERS_MODULE },
        }),
        post<Modalidad>("getModality"),
        post<TipoCarga>("getShipment"),
        post<Incoterm>("getIncoterms"),
        post<TipoContenedor>("getContainersList"),
        listActiveQuotePriorities(),
      ]);
    setup.value = rowsOf(setupAnswer)[0] ?? emptySetup();
    marketing.value = rowsOf(marketingAnswer).filter((item) => Number(item.status) === 1);
    // The shared staff list repeats a person once per active user and role.
    people.value = [...new Map(rowsOf(peopleAnswer).map((person) => [person.id, person])).values()];
    modalities.value = rowsOf(modalityAnswer);
    shipments.value = rowsOf(shipmentAnswer);
    incoterms.value = rowsOf(incotermAnswer);
    containerTypes.value = rowsOf(containerAnswer);
    priorities.value = rowsOf(priorityAnswer).filter((item) => item.active);
    if (header.value.status_id === null) {
      header.value.status_id = statuses.value.find((item) => Number(item.defaultstatus) === 1)?.id ?? null;
    }
    if (header.value.seller_id === null) {
      header.value.seller_id = people.value.find((person) => String(person.id) === String(sessionUser().id))?.id ?? null;
    }
    if (header.value.regime_id === null) {
      header.value.regime_id = setup.value.regimes.find((item) => item.is_default)?.id ?? null;
    }
    return setupAnswer;
  }

  function listUsedRows(quote: SavedQuote) {
    statuses.value = withUsed(statuses.value, "id", { id: quote.status_id, name: quote.status, status: 1 });
    priorities.value = withUsed(priorities.value, "id", { id: quote.priority_id, name: quote.priority, color_all: quote.priority_color });
    marketing.value = withUsed(marketing.value, "id", { id: quote.marketing_id, name: quote.marketing });
    people.value = withUsed(people.value, "id", { id: quote.seller_id, nombrecompleto: quote.seller });
    people.value = withUsed(people.value, "id", { id: quote.pricing_user_id, nombrecompleto: quote.pricing_user });
    modalities.value = withUsed(modalities.value, "id", { id: quote.modality_id, code: quote.modality_code, name: quote.modality });
    shipments.value = withUsed(shipments.value, "id", { id: quote.shipment_id, code: quote.shipment_code, embarque: quote.shipment });
    incoterms.value = withUsed(incoterms.value, "id", {
      id: quote.incoterm_id,
      name: quote.incoterm,
      description: quote.incoterm_description,
    });
    setup.value.regimes = withUsed(setup.value.regimes, "id", { id: quote.regime_id, name: quote.regime });
    setup.value.multipliers = [
      ...setup.value.multipliers,
      ...quote.multipliers.filter((used) => !multiplierFor(setup.value.multipliers, used.code, used.id_shipment)),
    ];
    setup.value.subtypes = withUsed(setup.value.subtypes, "id", { id: quote.aduana_subtype_id, name: quote.aduana_subtype });
    portsOrigin.value = withSavedPort([], "origin", quote);
    portsDestination.value = withSavedPort([], "destination", quote);
    for (const { container_id, name } of quote.containers) {
      containerTypes.value = withUsed(containerTypes.value, "id", { id: container_id, name });
    }
  }

  /**
   * Opens a saved quote: read-only with its saved amounts, or to edit it with live ones and its route's costs. Answers
   * the message of a failed load, or null.
   */
  async function openSaved(id: string, mode: { readonly: boolean }) {
    reset();
    readonly.value = mode.readonly;
    const isLatest = startOpening();
    const [answer, setupAnswer] = await Promise.all([
      request<{ quote: SavedQuote }>({ method: "get", url: url(`aduana_quotes/${id}`), headers: JSON_HEADERS }),
      loadCatalogs(),
    ]);
    if (!isLatest()) return null;
    const quote = rowsOf(answer)[0]?.quote;
    if (!quote) return answer.mensaje;
    void markAduanaQuoteNoticeSeenForQuote(id);
    if (!mode.readonly && hasFailed(setupAnswer)) return setupAnswer.mensaje;

    listUsedRows(quote);
    const state = stateFromSaved(quote);
    header.value = state.header;
    cargo.value = state.cargo;
    options.value = mode.readonly ? state.options : withLiveAmounts(state.options);
    notes.value = state.notes;
    pricingNotes.value = state.pricing_notes;
    adValorem.value = state.advalorem;
    selling.value = mode.readonly || options.value.length > 0;
    currentNumber.value = usedOptions.value[0]?.number ?? 1;
    loaded.value = { aduana_subtype_id: header.value.aduana_subtype_id, modality_id: header.value.modality_id };

    if (!mode.readonly) {
      if (header.value.aduana_subtype_id !== null) {
        const concepts = await fetchCosts();
        if (!isLatest()) return null;
        if (hasFailed(concepts)) return concepts.mensaje;
        candidates.value = rowsOf(concepts);
      }
      notesBase.value = JSON.stringify(defaultNotes(candidates.value, setup.value.notes, options.value));
      notesTouched.value = notesBase.value !== JSON.stringify(notes.value);
    }
    saved.value = quote;
    if (!mode.readonly) {
      savedPayload = JSON.stringify(payloadOf(true));
      loadPorts("origin", null);
      loadPorts("destination", null);
    }
    return null;
  }

  /** Reads the open quote again without closing it: after it is sent, or after a save that stays on the form. */
  async function refreshSaved() {
    if (!saved.value) return;
    const answer = await request<{ quote: SavedQuote }>({ method: "get", url: url(`aduana_quotes/${saved.value.id}`), headers: JSON_HEADERS });
    const quote = rowsOf(answer)[0]?.quote;
    if (!quote) return;
    header.value = stateFromSaved(quote).header;
    saved.value = quote;
    savedPayload = JSON.stringify(payloadOf(true));
  }

  const hasChanges = () => JSON.stringify(payloadOf(true)) !== savedPayload;

  async function loadPorts(kind: "origin" | "destination", search: string | null) {
    const isLatest = (kind === "origin" ? startPortOrigin : startPortDestination)();
    const target = kind === "origin" ? portsOrigin : portsDestination;
    const transport = shipment.value?.id_transport;
    if (!transport) {
      target.value = [];
      return;
    }
    const answer = await post<Puerto>(kind === "origin" ? "getPortBegin" : "getPortEnd", {
      id_branch: sessionBranchId(),
      id_transport: transport,
      id: kind === "origin" ? header.value.port_origin_id : header.value.port_destination_id,
      search,
    });
    if (isLatest()) target.value = saved.value ? withSavedPort(rowsOf(answer), kind, saved.value) : rowsOf(answer);
  }

  /** The active concepts of the chosen subtype's active sections. */
  async function fetchCosts() {
    loadingCosts.value = true;
    const answer = await request<ConceptCandidate>({
      method: "get",
      url: url("aduana_quote_subtype_concepts"),
      headers: JSON_HEADERS,
      params: { subtype_id: header.value.aduana_subtype_id },
    });
    loadingCosts.value = false;
    return answer;
  }

  async function loadPendingRoutes(confirmSubtypeChange: ConfirmSubtypeChange) {
    // The subtype or direction can change again while concepts load, so this runs until the loaded ones are current.
    while (routeReady.value && routeKey.value !== loadedRoute.value) {
      const current = { aduana_subtype_id: header.value.aduana_subtype_id, modality_id: header.value.modality_id };
      const previous = loaded.value;
      if (previous && sameId(previous.aduana_subtype_id, current.aduana_subtype_id)) {
        options.value = reloadGoodsTaxes(options.value, goodsTaxes.value);
        loaded.value = current;
        continue;
      }
      const answer = await fetchCosts();
      if (hasFailed(answer)) return answer.mensaje;
      if (!sameId(header.value.aduana_subtype_id, current.aduana_subtype_id)) continue;
      const hasLines = options.value.some((option) => option.lines.length > 0);
      const bringsPrices = rowsOf(answer).some((concept) => toNumber(concept.cost) > 0);
      if (hasLines && !(await confirmSubtypeChange(bringsPrices))) {
        header.value.aduana_subtype_id = previous?.aduana_subtype_id ?? null;
        continue;
      }
      candidates.value = rowsOf(answer);
      excludedSections.value = [];
      options.value = conceptLines(options.value, candidates.value);
      if (!previous || !sameId(previous.modality_id, current.modality_id)) {
        options.value = reloadGoodsTaxes(options.value, goodsTaxes.value);
      }
      loaded.value = current;
    }
    return null;
  }

  /**
   * Brings the quote to its current route; with costs in it, `confirmSubtypeChange` decides whether they are replaced.
   * Calls made meanwhile join the running one. Answers the message of a failed load, or null.
   */
  function syncRoute(confirmSubtypeChange: ConfirmSubtypeChange) {
    pendingSync ??= loadPendingRoutes(confirmSubtypeChange).finally(() => {
      pendingSync = null;
    });
    return pendingSync;
  }

  function startCosts() {
    if (options.value.length) return;
    const included = candidates.value.filter((candidate) => !excludedSections.value.includes(candidate.section));
    options.value = [firstOption(included, goodsTaxes.value, today())];
  }

  function isSectionIncluded(section: string) {
    return options.value.length ? sectionChecked(options.value, section) : !excludedSections.value.includes(section);
  }

  function setSectionIncluded(section: string, included: boolean) {
    if (options.value.length) {
      options.value = toggleSection(options.value, candidates.value, section, included);
      return;
    }
    const others = excludedSections.value.filter((name) => name !== section);
    excludedSections.value = included ? others : [...others, section];
  }

  function addOption(from: QuoteOption) {
    const number = Math.max(0, ...options.value.map((option) => option.number)) + 1;
    options.value = [...options.value, copyOption(from, number, today())];
    currentNumber.value = number;
  }

  function removeOption(number: number) {
    options.value = withoutOption(options.value, number);
    if (currentNumber.value === number) {
      currentNumber.value = Math.max(0, ...options.value.map((option) => option.number).filter((other) => other < number));
    }
  }

  function ensureNotes() {
    if (notesTouched.value || readonly.value) return;
    notes.value = defaultNotes(candidates.value, setup.value.notes, options.value);
    notesBase.value = JSON.stringify(notes.value);
  }

  function resetNotes() {
    notesTouched.value = false;
    ensureNotes();
  }

  const payloadOf = (isComplete: boolean) =>
    quotePayload(
      {
        header: header.value,
        cargo: cargo.value,
        options: options.value,
        notes: notes.value,
        pricing_notes: pricingNotes.value,
        advalorem: adValorem.value,
      },
      context.value,
      { isComplete, isFcl: fcl.value },
    );

  function save(isComplete: boolean) {
    if (pendingSave) return pendingSave;
    ensureNotes();
    const payload = payloadOf(isComplete);
    pendingSave = request<{ id: Id; number: number }>({
      ...(saved.value
        ? { method: "put", url: url(`aduana_quotes/${saved.value.id}`), data: { ...payload, updated_at: saved.value.updated_at, ...withAuthorization(approvedEditAdmin.value) } }
        : { method: "post", url: url("aduana_quotes"), data: payload }),
      headers: JSON_HEADERS,
    }).finally(() => {
      pendingSave = null;
    });
    return pendingSave;
  }

  const panelParams = (filters: AduanaQuoteListFilters) =>
    Object.fromEntries(Object.entries(filters.panel ?? {}).filter(([key, value]) => key !== "status_id" && value != null));

  const filterParams = (filters: AduanaQuoteListFilters) => ({
    ...(filters.view
      ? { view: filters.view, view_from: filters.from ?? undefined, view_to: filters.to ?? undefined }
      : { from: filters.from ?? undefined, to: filters.to ?? undefined }),
    status_id: filters.status_id ?? undefined,
    search: filters.search.trim() || undefined,
    ...panelParams(filters),
  });

  function list(filters: AduanaQuoteListFilters) {
    return request<AduanaQuoteListRow>({
      method: "get",
      url: url("aduana_quotes"),
      headers: JSON_HEADERS,
      params: { ...filterParams(filters), limit: filters.itemsPerPage, offset: (filters.page - 1) * filters.itemsPerPage },
    });
  }

  /** The status chips above the list, counted over the same filters. */
  function statusSummary(filters: AduanaQuoteListFilters) {
    return request<AduanaQuoteStatusCount>({
      method: "get",
      url: url("aduana_quote_status_summary"),
      headers: JSON_HEADERS,
      params: filterParams(filters),
    });
  }

  return {
    approvedEditAdmin,
    setup,
    marketing,
    statuses,
    people,
    modalities,
    shipments,
    incoterms,
    containerTypes,
    priorities,
    portsOrigin,
    portsDestination,
    header,
    cargo,
    sections,
    candidates,
    options,
    notes,
    notesTouched,
    notesOutdated,
    pricingNotes,
    adValorem,
    loadedRoute,
    loadingCosts,
    currentNumber,
    saved,
    readonly,
    editing,
    selling,
    usedOptions,
    currentOption,
    currentTotals,
    barColor,
    shipment,
    fcl,
    context,
    goodsTaxes,
    routeKey,
    routeReady,
    reset,
    loadStatuses,
    loadCatalogs,
    openSaved,
    refreshSaved,
    hasChanges,
    loadPorts,
    syncRoute,
    startCosts,
    isSectionIncluded,
    setSectionIncluded,
    addOption,
    removeOption,
    ensureNotes,
    resetNotes,
    save,
    list,
    statusSummary,
  };
});
