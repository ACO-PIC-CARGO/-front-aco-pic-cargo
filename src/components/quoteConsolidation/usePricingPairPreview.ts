import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion, TipoCarga } from "@/types/cotizacion";
import { usePricingStore } from "@/stores/pricing";
import { usePricingQuoteHold } from "./usePricingQuoteHold";

export const PAIR_PREVIEW_FAILED =
  "No pudimos armar la previsualización de la cotización unificada. Revisa tu conexión e intenta de nuevo.";

type PairPreview = { preview: DatosPrevisualizacion } | { problem: string };

/**
 * Pricing's preview of the Pricing quote of a unified pair. On Pricing's own screen it is built from the quote as it
 * stands; elsewhere that quote is loaded into the shared Pricing store, which gets back what it held right after.
 */
export function usePricingPairPreview() {
  const pricingStore = usePricingStore();
  const quoteHold = usePricingQuoteHold();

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
    const problem = await quoteHold.hold(pricingQuoteId);
    if (problem) return { problem };
    try {
      return { preview: await previewOfStoredQuote(tipo) };
    } catch (error) {
      console.error(error);
      return { problem: PAIR_PREVIEW_FAILED };
    } finally {
      quoteHold.release();
    }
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
