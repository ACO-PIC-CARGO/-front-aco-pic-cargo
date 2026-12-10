import type { Id } from "@/types/aduanaQuote";
import type { TipoCarga } from "@/types/cotizacion";
import { useAppStore } from "@/stores/app";
import { useEnterprisesStore } from "@/stores/enterprises";
import { useMasterusuariosStore } from "@/stores/masterusuarios";
import { usePricingStore } from "@/stores/pricing";

export const PRICING_QUOTE_LOAD_FAILED =
  "No pudimos cargar la cotización de Pricing unificada. Revisa tu conexión e intenta de nuevo.";

/**
 * Puts the Pricing quote of a unified pair in the shared Pricing store, loaded as Pricing's own view screen loads it,
 * so Pricing's preview, print and WhatsApp flow can run on it from another screen. `release` gives the store back.
 */
export function usePricingQuoteHold() {
  const pricingStore = usePricingStore();
  let held: typeof pricingStore.$state | null = null;

  function release() {
    if (held) pricingStore.$state = held;
    held = null;
  }

  /** Pricing's preview never settles without these, so a quote missing one is refused with what to complete. */
  function missingData(): string | null {
    const { idsentido, idtipocarga, idincoterms } = pricingStore.datosPrincipales;
    if (!idsentido) return "el sentido";
    if (!idtipocarga) return "el tipo de embarque";
    if (!idincoterms) return "el incoterm";
    if (!pricingStore.opcionCostos.some((option) => option.selected)) return "una opción seleccionada";
    return null;
  }

  async function loadCatalogs(): Promise<boolean> {
    pricingStore.page = 1;
    await Promise.allSettled([
      pricingStore.getShipment(),
      pricingStore.getModality(),
      pricingStore.getIncoterms(),
      pricingStore.getTipoCostos(),
      pricingStore.getMultiplicador(),
      pricingStore.getQuoteStatus(),
      pricingStore.getPersonalPricing(),
      pricingStore.getMarketingList(),
      pricingStore.getBegEndList(),
      pricingStore.obtenerDatosEmpresa(),
      useEnterprisesStore().obtenerImpuestoXEmpresa(),
      useMasterusuariosStore().cargarMasterDetallePercepcionAduana(),
      useAppStore().cargarProveedores(),
    ]);
    const { idtipocarga, idsentido, idincoterms, idorigen, iddestino } = pricingStore.datosPrincipales;
    const shipmentId = (idtipocarga as TipoCarga).id ?? idtipocarga;
    const shipment = pricingStore.listShipment.find((row) => row.id == shipmentId);
    const loaded =
      shipment !== undefined &&
      pricingStore.datosEmpresa.length > 0 &&
      pricingStore.listModality.some((row) => row.id == idsentido) &&
      pricingStore.listIncoterms.some((row) => row.id == idincoterms);
    if (loaded && shipment.id_transport) {
      await Promise.allSettled([
        pricingStore.getPortBegin({ id_transport: shipment.id_transport, id: idorigen }),
        pricingStore.getPortEnd({ id_transport: shipment.id_transport, id: iddestino }),
      ]);
    }
    return loaded;
  }

  /** Null once the quote is held; otherwise what to tell the user, with the store already given back. */
  async function hold(pricingQuoteId: Id): Promise<string | null> {
    held ??= { ...pricingStore.$state };
    let problem: string | null;
    try {
      problem = await pricingStore.getQuote({ id: String(pricingQuoteId) });
      const missing = problem ? null : missingData();
      if (missing) problem = `A la cotización de Pricing ${pricingStore.nro_quote} le falta ${missing}. Complétala en Pricing y vuelve a intentarlo.`;
      else if (!problem && !(await loadCatalogs())) problem = PRICING_QUOTE_LOAD_FAILED;
    } catch (error) {
      console.error(error);
      problem = PRICING_QUOTE_LOAD_FAILED;
    }
    if (problem) release();
    return problem;
  }

  return { hold, release };
}
