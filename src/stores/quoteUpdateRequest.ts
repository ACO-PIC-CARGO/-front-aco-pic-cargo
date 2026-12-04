import { defineStore } from "pinia";
import { computed, ref } from "vue";
import Swal from "sweetalert2";
import { hasFailed, notifySuccess, request } from "@/utils/request";
import { usePricingStore } from "@/stores/pricing";
import type {
  HouseQuoteHistoryRow,
  QuoteUpdateHouseState,
  QuoteUpdateRequestDetail,
  QuoteUpdateRequestForm,
  QuoteUpdateRequestRow,
} from "@/types/quoteUpdateRequest";

export const OPERATIONS_UPDATE_ROUTE = "operacionesQuote";

const NOT_ASSOCIATED = (nro: string, reason: string) =>
  `Se registró la cotización ${nro}, pero no se pudo asociar al expediente: ${reason}`;

type PricingStore = ReturnType<typeof usePricingStore>;

// What, when changed, makes the house's Control de Gastos be recalculated: the cargo data and the selected costs.
export const cargoAndCostsSnapshot = (pricing: Pick<PricingStore, "datosPrincipales" | "opcionCostos">): string => {
  const { peso, volumen, numerobultos, amount, containers } = pricing.datosPrincipales;
  const costs = pricing.opcionCostos
    .filter((option) => option.selected)
    .map((option) =>
      (option.listCostos || [])
        .filter((cost) => cost.status == 1 || cost.status === true)
        .map((cost) => [
          cost.code_cost,
          cost.id_proveedor,
          cost.id_multiplicador,
          Number(cost.costounitario ?? 0),
          Number(cost.subtotal ?? 0),
          cost.esventaflag,
          cost.esopcionflag,
        ])
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    );
  const boxes = (containers || []).map((box) => [box.id_containers ?? box.id, box.cantidad ?? 0]);
  return JSON.stringify([Number(peso ?? 0), Number(volumen ?? 0), Number(numerobultos ?? 0), Number(amount ?? 0), boxes, costs]);
};

const sameNumber = (a: unknown, b: unknown) => Math.abs(Number(a ?? 0) - Number(b ?? 0)) < 0.0005;

// FCL: container type -> quantity, only the types with a quantity.
const containerCounts = (lines: { id: unknown; cantidad: unknown }[]): string =>
  JSON.stringify(
    lines
      .map((line) => [Number(line.id), Number(line.cantidad) || 0])
      .filter(([, cantidad]) => cantidad! > 0)
      .sort((a, b) => a[0]! - b[0]!),
  );

// Requested changes that the edited quote does not have yet (labels to show the user).
export const pendingRequestedChanges = (
  detail: Pick<
    QuoteUpdateRequestDetail,
    "peso_solicitado" | "volumen_solicitado" | "monto_solicitado" | "date_end_operaciones" | "esfclflag" | "contenedores_solicitado"
  >,
  pricing: Pick<PricingStore, "datosPrincipales" | "opcionCostos">,
): string[] => {
  const { peso, volumen, amount, containers } = pricing.datosPrincipales;
  const validity = pricing.opcionCostos.find((option) => option.selected)?.date_end ?? null;
  const fclPending =
    detail.esfclflag &&
    containerCounts((containers ?? []).map((box) => ({ id: box.id_containers ?? box.id, cantidad: box.cantidad }))) !==
      containerCounts((detail.contenedores_solicitado ?? []).map((line) => ({ id: line.id_containers, cantidad: line.cantidad })));
  return [
    !detail.esfclflag && !sameNumber(peso, detail.peso_solicitado) && "Peso",
    !detail.esfclflag && !sameNumber(volumen, detail.volumen_solicitado) && "Volumen",
    fclPending && "Contenedores",
    !sameNumber(amount, detail.monto_solicitado) && "Valor de mercancía",
    !!detail.date_end_operaciones && validity !== detail.date_end_operaciones && "Vigencia para Operaciones",
  ].filter((label): label is string => !!label);
};

export const useQuoteUpdateRequestStore = defineStore("quoteUpdateRequest", () => {
  const requests = ref<QuoteUpdateRequestRow[]>([]);
  const loadingList = ref(false);
  const listError = ref("");
  const pendingCount = computed(() => requests.value.filter((row) => !row.actualizadoflag).length);

  // Operaciones view: the request being attended and the loaded quote's cargo/costs.
  const current = ref<QuoteUpdateRequestDetail | null>(null);
  const loadedSnapshot = ref("");

  async function houseState(houseId: number): Promise<{ state: QuoteUpdateHouseState | null; error: string | null }> {
    const response = await request<QuoteUpdateHouseState>({ method: "get", url: `house_quote_update/${houseId}` });
    if (hasFailed(response)) return { state: null, error: response.mensaje };
    return { state: response.data[0] ?? null, error: null };
  }

  async function createRequest(houseId: number, form: QuoteUpdateRequestForm): Promise<string | null> {
    const response = await request({ method: "post", url: `house_quote_update/${houseId}`, data: form });
    if (!response.estadoflag) return response.mensaje;
    notifySuccess(response.mensaje);
    return null;
  }

  async function houseHistory(houseId: number): Promise<{ rows: HouseQuoteHistoryRow[]; error: string | null }> {
    const response = await request<HouseQuoteHistoryRow>({ method: "get", url: `house_quote_history/${houseId}` });
    if (hasFailed(response)) return { rows: [], error: response.mensaje };
    return { rows: response.data, error: null };
  }

  async function loadRequests(): Promise<void> {
    loadingList.value = true;
    const response = await request<QuoteUpdateRequestRow>({ method: "get", url: "quote_update_requests" });
    loadingList.value = false;
    listError.value = hasFailed(response) ? response.mensaje : "";
    requests.value = response.data;
  }

  async function loadRequest(requestId: number): Promise<string | null> {
    const response = await request<QuoteUpdateRequestDetail>({ method: "get", url: `quote_update_requests/${requestId}` });
    current.value = response.data[0] ?? null;
    return current.value ? null : response.mensaje;
  }

  function rememberLoadedQuote(): void {
    loadedSnapshot.value = cargoAndCostsSnapshot(usePricingStore());
  }

  // Saves the edited quote as a new one (new number, same data) and puts it in the house instead of the old one.
  // When the cargo or the costs changed, the house's quote income and costs are recalculated too.
  async function saveFromOperations(requestId: number): Promise<boolean> {
    const pricing = usePricingStore();
    const recalcular = cargoAndCostsSnapshot(pricing) !== loadedSnapshot.value;
    // The loaded quote's number ("15350-P") is not a new quote's; the database assigns the next one.
    pricing.datosPrincipales.quote = undefined;
    const saved = await pricing.registrarQuote({ fullflag: true });
    if (!saved.estadoflag) {
      Swal.fire({ icon: "error", title: "No se guardó la cotización", text: saved.mensaje });
      return false;
    }
    let list_ventas: unknown[] = [];
    let list_costos: unknown[] = [];
    if (recalcular) {
      await pricing.getInstructivoId({ id: pricing.id! });
      await pricing.generaInstructivoparaguardata();
      const selected = pricing.listIngresosInstructivoAprobar[0];
      list_ventas = selected?.dataVentas ?? [];
      list_costos = selected?.dataCostos ?? [];
    }
    const applied = await request({
      method: "put",
      url: `quote_update_requests/${requestId}/apply`,
      data: { id_quote_new: pricing.id, recalcular, list_ventas, list_costos },
    });
    if (!applied.estadoflag) {
      await Swal.fire({ icon: "error", title: "Solicitud sin atender", text: NOT_ASSOCIATED(String(pricing.nro_quote), applied.mensaje) });
      return false;
    }
    notifySuccess(applied.mensaje);
    return true;
  }

  return {
    requests,
    loadingList,
    listError,
    pendingCount,
    current,
    houseState,
    createRequest,
    houseHistory,
    loadRequests,
    loadRequest,
    rememberLoadedQuote,
    saveFromOperations,
  };
});
