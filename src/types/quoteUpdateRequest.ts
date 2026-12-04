// Solicitud de actualización de datos por Tarifa Vencida (House -> Pricing).

/** FCL: one container type and how many. */
export interface QuoteContainerLine {
  id_containers: number;
  name: string;
  cantidad: number;
}

export interface QuoteUpdateHouseState {
  id_quote: number | null;
  nro_quote: string | null;
  peso: number | null;
  volumen: number | null;
  monto: number | null;
  valid_until: string | null;
  dias_para_vencer: number | null;
  puede_solicitar: boolean;
  motivo: string | null;
  id_request: number | null;
  codigo_request: string | null;
  fecha_request: string | null;
  usuario_request: string | null;
  es_fcl: boolean;
  contenedores: QuoteContainerLine[] | null;
}

export interface QuoteUpdateRequestForm {
  peso: number | null;
  volumen: number | null;
  monto: number | null;
  date_end_operaciones: string | null;
  comentario: string;
  contenedores: QuoteContainerLine[];
}

export interface QuoteUpdateRequestRow {
  id: number;
  codigo: string;
  created_at: string;
  usuario_solicitud: string | null;
  id_quote: number;
  nro_quote: string;
  id_quote_new: number | null;
  nro_quote_new: string | null;
  id_house: number;
  code_house: string | null;
  cliente: string | null;
  ejecutivo_pricing: string | null;
  sentido: string | null;
  tipo_embarque: string | null;
  incoterm: string | null;
  origen: string | null;
  destino: string | null;
  date_end_original: string | null;
  date_end_operaciones: string | null;
  actualizadoflag: boolean;
  fecha_atencion: string | null;
  usuario_atencion: string | null;
}

export interface QuoteUpdateRequestDetail {
  id: number;
  codigo: string;
  created_at: string;
  usuario_solicitud: string | null;
  id_house: number;
  code_house: string | null;
  id_quote: number;
  nro_quote: string;
  peso_original: number | null;
  volumen_original: number | null;
  monto_original: number | null;
  date_end_original: string | null;
  peso_solicitado: number | null;
  volumen_solicitado: number | null;
  monto_solicitado: number | null;
  date_end_operaciones: string | null;
  comentario: string | null;
  actualizadoflag: boolean;
  id_quote_new: number | null;
  nro_quote_new: string | null;
  puede_actualizar: boolean;
  motivo: string | null;
  esfclflag: boolean;
  contenedores_original: QuoteContainerLine[] | null;
  contenedores_solicitado: QuoteContainerLine[] | null;
}

export interface HouseQuoteHistoryRow {
  id: number;
  codigo: string;
  id_quote: number;
  nro_quote: string;
  peso_original: number | null;
  volumen_original: number | null;
  monto_original: number | null;
  date_end_original: string | null;
  id_quote_new: number | null;
  nro_quote_new: string | null;
  date_end_new: string | null;
  recalculadoflag: boolean;
  created_at: string;
  usuario_solicitud: string | null;
  fecha_atencion: string | null;
  usuario_atencion: string | null;
  esfclflag: boolean;
  contenedores_original: QuoteContainerLine[] | null;
}

/** One row of the comparison: quoted value, requested value and their difference. */
export interface QuoteUpdateComparisonRow {
  key: "peso" | "volumen" | "monto";
  original: string;
  requested: string;
  difference: string;
  changed: boolean;
}
