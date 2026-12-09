/** Which quote the instructivo is working on: its draft, shippers and payments live in that quote's own tables. */
export type InstructivoQuoteKind = "PRICING" | "ADUANA_QUOTE";

const isAduana = (kind: InstructivoQuoteKind) => kind === "ADUANA_QUOTE";

export const instructivoSavePath = (kind: InstructivoQuoteKind, quoteId: number | string) =>
  isAduana(kind) ? `aduana_quote_instructivo/${quoteId}` : "actualizar_datos_instructivo_manual";

export const instructivoPreviewPath = (kind: InstructivoQuoteKind, quoteId: number | string) =>
  isAduana(kind) ? `aduana_quote_preview_instructivo/${quoteId}` : "quote_preview_instructivo_manual";

export const instructivoShippersRequest = (kind: InstructivoQuoteKind, quoteId: unknown) =>
  isAduana(kind)
    ? { path: `aduana_quote_shippers/${quoteId}`, params: {} }
    : { path: "listar_shippers_quote", params: { id_quote: quoteId } };

export const instructivoSupportsPath = (kind: InstructivoQuoteKind, quoteId: number | string) =>
  isAduana(kind) ? `aduana_quote_pago_proveedor_soportes/${quoteId}` : `quote_pago_proveedor_soportes/${quoteId}`;
