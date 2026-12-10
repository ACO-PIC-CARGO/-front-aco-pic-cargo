import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion, TipoCarga } from "@/types/cotizacion";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";

export const PAIR_PREVIEW_FAILED =
  "No pudimos armar la previsualización de la cotización unificada. Revisa tu conexión e intenta de nuevo.";

type PairPreview = { preview: DatosPrevisualizacion } | { problem: string };

/**
 * Pricing's preview of the Pricing quote an Aduanas quote is unified with. It loads that quote into the shared
 * Pricing store, which the Aduanas instructivo also uses, so `close` gives the store back what it held.
 */
export function usePricingPairPreview() {
  const pricingStore = usePricingStore();
  const enterprisesStore = useEnterprisesStore();
  let held: typeof pricingStore.$state | null = null;

  function close() {
    if (held) pricingStore.$state = held;
    held = null;
  }

  /** Loads what Pricing's preview reads; false when a catalog it cannot do without is missing. */
  async function loadCatalogs(): Promise<boolean> {
    await Promise.all([
      pricingStore.getShipment(),
      pricingStore.getModality(),
      pricingStore.getIncoterms(),
      pricingStore.getTipoCostos(),
      pricingStore.getMultiplicador(),
      pricingStore.obtenerDatosEmpresa(),
      enterprisesStore.obtenerImpuestoXEmpresa(),
    ]);
    const { idtipocarga, idsentido, idincoterms, idorigen, iddestino } = pricingStore.datosPrincipales;
    const shipmentId = (idtipocarga as TipoCarga | undefined)?.id ?? idtipocarga;
    const shipment = pricingStore.listShipment.find((row) => row.id == shipmentId);
    // predata never settles when one of these is missing, so it must not be called without them.
    const complete =
      shipment !== undefined &&
      pricingStore.datosEmpresa.length > 0 &&
      pricingStore.listModality.some((row) => row.id == idsentido) &&
      pricingStore.listIncoterms.some((row) => row.id == idincoterms);
    if (!complete) return false;
    if (shipment.id_transport) {
      await Promise.all([
        pricingStore.getPortBegin({ id_transport: shipment.id_transport, id: idorigen }),
        pricingStore.getPortEnd({ id_transport: shipment.id_transport, id: iddestino }),
      ]);
    }
    return true;
  }

  async function open(pricingQuoteId: Id, tipo: string): Promise<PairPreview> {
    held ??= { ...pricingStore.$state };
    try {
      const problem = await pricingStore.getQuote({ id: String(pricingQuoteId) });
      if (problem) {
        close();
        return { problem };
      }
      if (await loadCatalogs()) return { preview: await pricingStore.predata({ tipo }) };
    } catch (error) {
      console.error(error);
    }
    close();
    return { problem: PAIR_PREVIEW_FAILED };
  }

  return { open, close };
}
