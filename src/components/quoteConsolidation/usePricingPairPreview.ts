import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion, TipoCarga } from "@/types/cotizacion";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";

export const PAIR_PREVIEW_FAILED =
  "No pudimos armar la previsualización de la cotización unificada. Revisa tu conexión e intenta de nuevo.";

type PairPreview = { preview: DatosPrevisualizacion } | { problem: string };

/**
 * Pricing's preview of the Pricing quote of a unified pair. On Pricing's own screen it is built from the quote as it
 * stands; elsewhere that quote is loaded into the shared Pricing store, which gets back what it held right after.
 */
export function usePricingPairPreview() {
  const pricingStore = usePricingStore();
  const enterprisesStore = useEnterprisesStore();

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
    const { idsentido, idincoterms, idorigen, iddestino } = pricingStore.datosPrincipales;
    const shipment = shipmentOfQuote();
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

  function shipmentOfQuote() {
    const { idtipocarga } = pricingStore.datosPrincipales;
    const shipmentId = (idtipocarga as TipoCarga | undefined)?.id ?? idtipocarga;
    return pricingStore.listShipment.find((row) => row.id == shipmentId);
  }

  /** What PreviewQuote would otherwise read from the store, so the preview outlives the store's quote. */
  async function previewOfStoredQuote(tipo: string): Promise<DatosPrevisualizacion> {
    const preview = await pricingStore.predata({ tipo });
    return {
      ...preview,
      nro_quote: pricingStore.nro_quote,
      datosCarga: { ...pricingStore.datosPrincipales },
      esFCL: shipmentOfQuote()?.code === "FCL",
    };
  }

  async function previewOfOtherQuote(pricingQuoteId: Id, tipo: string): Promise<PairPreview> {
    const held = { ...pricingStore.$state };
    try {
      const problem = await pricingStore.getQuote({ id: String(pricingQuoteId) });
      if (problem) return { problem };
      if (await loadCatalogs()) return { preview: await previewOfStoredQuote(tipo) };
    } catch (error) {
      console.error(error);
    } finally {
      pricingStore.$state = held;
    }
    return { problem: PAIR_PREVIEW_FAILED };
  }

  async function build(pricingQuoteId: Id, tipo: string): Promise<PairPreview> {
    const isOpenHere = pricingStore.quoteKind === "PRICING" && String(pricingStore.id) === String(pricingQuoteId);
    if (!isOpenHere) return previewOfOtherQuote(pricingQuoteId, tipo);
    try {
      await pricingStore.obtenerDatosEmpresa();
      return { preview: await previewOfStoredQuote(tipo) };
    } catch (error) {
      console.error(error);
      return { problem: PAIR_PREVIEW_FAILED };
    }
  }

  return { build };
}
