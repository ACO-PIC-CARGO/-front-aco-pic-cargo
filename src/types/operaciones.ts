import type { ArchivoSubido } from "@/types/archivos";
import type { ComentarioEstadoHouse } from "@/types/catalogos";
import type { CotizacionListado, LineaInstructivo } from "@/types/cotizacion";

export interface ComentarioHouse {
  fecha?: string;
  ejecutivo?: string;
  comentario?: string;
  nombre?: string;
}

export interface HouseDetalle {
  id?: number;
  id_master?: number;
  id_operador?: number | string;
  nro_hbl?: string;
  consigner?: string;
  id_transport?: number | string;
  telexconfirmado?: boolean;
  fechaconfirmaciontelex?: string;
  id_incoterms?: number | string;
  id_cot?: number | string;
  id_quoteaduana?: number | string;
  id_aduana_quote?: number | string | null;
  aduana_quote_code?: string | null;
  id_notify?: number | string;
  id_aerolinea?: number | string;
  id_coloader?: number | string;
  id_vendedor?: number | string;
  id_pricing?: number | string;
  id_naviera?: number | string;
  id_motonave?: number | string;
  nro_viaje?: string;
  id_conditions?: number | string;
  id_moneda?: number | string;
  url_onedrive?: string;
  id_consigner_real?: number | string;
  itemshousecontainers?: unknown[];
  nro_declaracion_aduana?: string;
  canal_aduana?: string;
  services?: ServicioHouse[];
  token_rastreo?: string;
  code_master?: string;
  code_house?: string;
  modality?: string;
  id_modality?: number | string;
  id_shipment?: number | string;
  id_port_begin?: number | string;
  id_port_end?: number | string;
  id_proveedor?: number | string;
  id_consigner?: number | string;
  emailaddress_clientefinal?: string;
  fecha_etd?: string;
  fecha_eta?: string;
  bultos?: number | string;
  peso?: number | string;
  volumen?: number | string;
  monto?: number | string;
  cantidad_houses_x_master?: number;
  list_comentarios?: ComentarioHouse[];
  shipment?: string;
  incoterms?: string;
  port_begin?: string;
  port_end?: string;
  aerolinea?: string;
  naviera?: string;
  coloader?: string;
  peso_cargable?: number | string;
  quote?: string;
  proveedor?: string;
  consigner_real?: string;
  notify?: string;
  motonave?: string;
  conditions?: string;
  moneda?: string;
}

export interface FiltroHouseConsulta {
  id_branch?: number;
  [campo: string]: unknown;
}

export interface FacturaFiscal {
  id?: number;
  estadoflag?: boolean;
  originalname?: string;
  type?: string;
  tipo_pago?: number;
  nro_factura?: string;
  path?: string;
}

export interface HouseFacturable {
  id_house?: number | string;
  id_correlativo?: number | string;
}

export interface ArchivoCargado extends ArchivoSubido {
  insertid: number;
  ruta: string;
}

export interface ComentarioMaster {
  id_entitie?: number;
  id_master?: number;
  fecha?: number | string;
  comentario?: number | string;
}

export interface ComentarioMasterFila {
  id: number;
  fecha: string;
  ejecutivo: string | null;
  comentario: string;
  // comentarios hechos en un house del máster: el house y su cliente (null en los del máster)
  id_house?: number | null;
  cliente?: string | null;
}

/** Comentario de un house (pantalla del house, debajo de Datos de Aduana). */
export interface ComentarioHouseFila {
  id: number;
  fecha: string;
  ejecutivo: string | null;
  comentario: string;
}

export type CampoFechaMaster = "fecha_etd" | "fecha_eta" | "fecha_disponibilidad";

export interface HistorialFechaMaster {
  id: number;
  campo: CampoFechaMaster;
  fecha: string | null;
  fecha_modificacion: string;
  responsable: string | null;
}

export interface FilaConsolidacion {
  fecha_operacion_sistema?: string;
  fecha_operacion_banco?: string;
  name_proveedor?: string;
  monto_sistema?: number | string;
  monto_banco?: number | string;
  nro_operacion?: string;
}

export interface ConfigAviso {
  aviso_llegada?: string;
  aviso_llegada_original?: string;
}

export interface RegistroBitacoraHouse {
  id: number;
  id_bitacora: number;
  namebitacora: string;
  comentario: string;
  date: string;
  visible_cliente: boolean | number;
  orden: number;
}

export interface BitacoraLinealHouse {
  id: number;
  orden: number;
  comentarios?: ComentarioEstadoHouse[];
}

export interface ServicioHouse {
  id?: number;
  id_begend?: number;
  namebegend?: string;
  position_begend?: number;
  nameservice?: string;
  status?: number | string | boolean;
  date_service?: string | null;
  updated_at?: string | null;
  created_at?: string;
  color?: string;
  showDatePicker?: boolean;
}

export interface ServicioPorIncoterm {
  id_begend: number;
  updated_at?: string | null;
  namebegend: string;
  position_begend: number;
  namegroupservice: string;
}

export interface HouseCambio {
  id: number;
  house: string;
}

export interface CotizacionAsociableHouse extends CotizacionListado {
  listIngresosInstructivo: LineaInstructivo[];
  listCostosInstructivo: LineaInstructivo[];
}

export interface ItemNotificacion {
  title: string;
  value: number | string;
}

export interface HouseNotice {
  id: number | string | null;
  title: string;
}

/** Notice email as the client will receive it, built for the session branch. */
export interface HouseNoticePreview {
  html: string;
  email: string;
  asunto: string;
  remitente: string;
  responder_a: string | null;
}

export interface NotificacionHouse {
  estadoflag: boolean;
  mensaje: string;
  tipomensaje: string;
  id: number | string;
  codigo: string | null;
  descripcion: string | null;
  fecha: string | null;
  enviadoflag: boolean | null;
}

export interface CuentaBancariaPic {
  id: number;
  label: string;
  cuenta: string;
  cci: string;
  symbol: string;
  banco?: string;
  /** nombre completo del banco (BCP -> Banco de Crédito del Perú) */
  banco_nombre?: string;
  moneda?: string;
  id_coins?: number;
  esprincipalflag?: boolean;
  // Only the accounts flagged for arrival notices are offered to the client.
  esavisollegada?: boolean;
}

export interface CuentaBancariaListado {
  id: number;
  id_bank: number;
  bank_name: string;
  id_coin: number;
  coin_acronym: string;
  nrocuenta: string;
  nrocci: string | null;
  status: number;
  esprincipalflag: boolean;
  esavisollegada: boolean;
}

export type FlagFiltro = boolean | null;

export interface FiltroCuentasBancarias {
  id_bank: number | null;
  nrocuenta: string;
  nrocci: string;
  esprincipalflag: FlagFiltro;
  esavisollegada: FlagFiltro;
  status: number | null;
  id_coin: number | null;
}

export interface CuentaBancariaForm {
  id: number | null;
  id_bank: number | null;
  id_coin: number | null;
  nrocuenta: string;
  nrocci: string;
  status: number;
  esprincipalflag: boolean;
  esavisollegada: boolean;
}

export interface OpcionBanco {
  id: number;
  name: string;
  acronym?: string;
}

export interface PasoBitacoraTracking {
  id: number;
  fecha: string;
  namebitacora: string;
  comentario: string;
  visible_cliente: boolean | number;
}

export interface TrackingCarga {
  total_pasos_bitacora: number;
  pasos_bitacora: PasoBitacoraTracking[];
  nameshipment?: string;
  namelongshipment?: string;
  flagpais_portbegin?: string;
  flagpais_portend?: string;
  namelong_portbegin?: string;
  namelong_portend?: string;
}
