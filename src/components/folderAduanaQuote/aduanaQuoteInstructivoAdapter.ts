import type { ClienteCotizacion, DatosPrincipales } from "@/types/cotizacion";
import type { AduanaInstructivoData, SavedQuote } from "@/types/aduanaQuote";
import type { usePricingStore } from "@/stores/pricing";
import { request, rowsOf } from "@/utils/request";
import { getAduanaInstructivoData } from "./aduanaQuoteInstructivoApi";
import { adValoremFromSaved } from "./aduanaQuoteSaved";

export interface PricingInstructivoState {
  id: number;
  nro_quote: string;
  nro_exp: string;
  aprobadoflag: boolean;
  datosPrincipales: DatosPrincipales;
  dataCliente: ClienteCotizacion & { emailaddress: string | null };
}

const idOf = (value: number | string | null) => (value == null ? "" : Number(value));

/** The Aduanas quote in the fields Pricing's instructivo reads from its store. */
export const pricingStateFromAduanaQuote = (quote: SavedQuote, data: AduanaInstructivoData): PricingInstructivoState => ({
  id: Number(quote.id),
  nro_quote: `${quote.number}-A`,
  nro_exp: data.code_master ?? "",
  aprobadoflag: Boolean(quote.approved_at),
  datosPrincipales: {
    id: Number(quote.id),
    nombre: quote.client,
    nameStatusQuote: quote.status,
    idsentido: idOf(quote.modality_id),
    idtipocarga: idOf(quote.shipment_id),
    id_shipment_subtype: quote.shipment_subtype_id == null ? null : Number(quote.shipment_subtype_id),
    shipment_subtype: quote.shipment_subtype,
    idincoterms: idOf(quote.incoterm_id),
    idorigen: idOf(quote.port_origin_id),
    iddestino: idOf(quote.port_destination_id),
    id_vendedor: idOf(quote.seller_id),
    id_pricing: idOf(quote.pricing_user_id),
    id_proveedor: null,
    peso: quote.weight_kg,
    volumen: quote.volume_m3,
    descripcioncarga: quote.goods_description,
    telefono: quote.client_phone ?? "",
    url_folderonedrive: null,
    url_folderonedriveexp: data.master_folder,
    advalorem: adValoremFromSaved(quote),
    datosinstructivomanual: quote.instructivo ?? undefined,
  },
  dataCliente: {
    id: Number(quote.client_id),
    nombrecompleto: quote.client,
    document: data.client_document,
    address: data.client_address,
    emailaddress: data.client_email,
  },
});

/** Leaves the Pricing store holding the Aduanas quote, so its instructivo saves and reads through the Aduanas routes. */
export const applyToPricingStore = (store: ReturnType<typeof usePricingStore>, state: PricingInstructivoState) => {
  store.quoteKind = "ADUANA_QUOTE";
  store.id = state.id;
  store.nro_quote = state.nro_quote;
  store.nro_exp = state.nro_exp;
  store.aprobadoflag = state.aprobadoflag;
  store.datosPrincipales = state.datosPrincipales;
  store.dataCliente = state.dataCliente;
  store.opcionCostos = [];
};

const LOAD_FAILED = "No pudimos abrir la cotización de Aduanas. Recarga la página e intenta de nuevo.";

/** Loads a saved Aduanas quote into the Pricing store for its instructivo; answers the problem, or null when loaded. */
export async function loadAduanaQuoteIntoPricingStore(store: ReturnType<typeof usePricingStore>, quoteId: number | string) {
  const [view, data] = await Promise.all([
    request<{ quote: SavedQuote }>({ method: "get", url: `${import.meta.env.VITE_URL_MAIN}aduana_quotes/${quoteId}` }),
    getAduanaInstructivoData(quoteId),
  ]);
  const quote = rowsOf(view)[0]?.quote;
  const extra = rowsOf(data)[0];
  if (!quote || !extra) return (!view.estadoflag && view.mensaje) || (!data.estadoflag && data.mensaje) || LOAD_FAILED;
  applyToPricingStore(store, pricingStateFromAduanaQuote(quote, extra));
  return null;
}
