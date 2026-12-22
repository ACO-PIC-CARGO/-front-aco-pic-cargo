import type { DocumentoAdminSolicitud, ExpedienteAmarrado } from "@/types/solicitudReporte";
import type { ArchivoInicial } from "@/types/archivos";
import type { ArchivosInstructivoSolicitud } from "@/composables/usePagoProveedorInstructivo";

export type Monto = number | string;

/** Side of Control de Gastos a row belongs to: the Pricing quote or the Aduanas quote. */
export type ExpenseOrigin = "PRICING" | "ADUANA";

export interface SectionedRow {
  origin?: ExpenseOrigin;
  section_name?: string | null;
}

export interface GoodsTax {
  name: string;
  amount: number;
}

/** The other half of a unified pair; without expediente when it was not sent to Operaciones yet. */
export interface UnifiedWith {
  quote: string;
  here: boolean;
  id_master: number | null;
  code_master: string | null;
}

export interface EgresoDetalle extends SectionedRow {
  id?: number;
  id_proveedor?: number;
  id_master?: number;
  id_correlativo?: Monto;
  nombre_proveedor?: string;
  id_house?: number | null;
  code_house?: string;
  consigner?: string;
  concepto?: string;
  acronym?: string;
  id_coins?: number | null;
  tipocambio?: Monto;
  pagado?: number | boolean;
  statusadmin?: number | boolean;
  monto_op?: Monto;
  igv_op?: Monto;
  igv_pr?: Monto;
  total_op: Monto;
  total_pr: Monto;
  monto_pr?: Monto;
  montoopcuentabanco?: Monto;
  igvopcuentabanco?: Monto;
  totalopcuentabanco?: Monto;
  fecha_pago_letra?: string;
  path?: string;
}

export interface CuotaProveedor {
  porcentaje: Monto;
  fecha: string;
}

export interface EgresoProveedor {
  id_proveedor?: number;
  id_master?: number;
  id_correlativo?: Monto;
  nombre_proveedor?: string;
  detalle: EgresoDetalle[];
  total_total_op: Monto;
  total_total_pr: Monto;
  monto_pagar_op: Monto;
  nro_cuotas?: number;
  cuotas: CuotaProveedor[];
  tipocambio?: Monto;
  docs: number;
  solicitudes: number;
  code_tipo_proveedor?: string;
  isExpanded?: boolean;
  [campo: string]: unknown;
}

export interface EgresoForm {
  id: number | null;
  id_orders: number | string | null;
  concepto: string;
  statusCalcula: boolean;
  opcion: boolean | null;
  numero: string;
  fecha: string;
  monto_op: Monto;
  montoopview: Monto;
  igv_op: Monto;
  total_op: Monto;
  monto_pr: Monto;
  igv_pr: Monto;
  total_pr: Monto;
  id_proveedor: number | null;
  montoopcuentabanco: Monto;
  igvopcuentabanco: Monto;
  totalopcuentabanco: Monto;
  pagado?: number;
  igvopview?: Monto;
  totalopview?: Monto;
  id_coins?: number | null;
}

export interface CuentaBancariaProveedor {
  id?: number;
  beneficiario?: string;
  nameaccount?: string;
  namebanks?: string;
  namecoins?: string;
  accountnumber?: string;
  // moneda de la cuenta: la solicitud de pago solo ofrece las de la moneda del correlativo
  id_coins?: number | null;
  symbol?: string | null;
  // nombre completo del banco (namebanks es la sigla)
  namebanksfull?: string | null;
}

export interface FacturaProveedorCargada {
  id: number;
  type?: string;
  type_pago?: number | string;
  number?: string;
  estadoflag?: boolean;
  monto?: Monto;
  originalname?: string;
  path: string;
}

export interface SolicitudPagoListada {
  /** solicitud del Reporte de Cuentas con varios expedientes: sus datos no se editan */
  multiexpedienteflag?: boolean;
  /** expedientes amarrados a la solicitud (solo la del reporte) */
  expedientes_solicitud?: string | null;
  id: number;
  path: string;
  status: number;
  [campo: string]: unknown;
}

export interface CuentaBancariaForm {
  id_entities: string | number | undefined;
  nro_cuenta: string;
  cci: string;
  id_banco: string;
  id_coins: string;
  nro_swift: string;
  id_intermediario: string;
  nro_cuenta_intermediario: string;
  beneficiario?: string;
}

export interface EncabezadoColumna {
  title: string;
  key: string;
  align?: "start" | "center" | "end";
  sortable?: boolean;
}

export interface MonedaItem {
  id: number;
  symbol: string;
  acronym?: string;
}

export interface ProveedorItem {
  id: number;
  id_tipotransaccion?: number | string;
}

export interface ExpedienteItem {
  id: number;
  code_master?: string;
}

export interface GrupoCliente {
  id_house: number | null;
  code_house: string;
  consigner: string;
}

export interface DocumentoQuote {
  key: string;
  label: string;
  flag: boolean;
  file: ArchivoInicial | null;
  editable: boolean;
}

export interface DatosInstructivoManual {
  listaDocumentos?: DocumentoQuote[];
  [campo: string]: unknown;
}

export interface IngresoDetalle extends SectionedRow {
  id?: number;
  id_house?: number;
  id_orders?: number;
  id_coins?: number | null;
  id_correlativo?: Monto;
  concepto?: string;
  symbol?: string;
  acronym?: string;
  facturado?: boolean | number;
  tipocambio?: Monto;
  tipo_pago?: boolean | number | string | null;
  monto_op?: Monto;
  igv_op?: Monto;
  igv_pr?: Monto;
  montoopcuentabanco?: Monto;
  igvopcuentabanco?: Monto;
  totalopcuentabanco?: Monto;
  total_op: Monto;
  total_pr: Monto;
  monto_pr?: Monto;
  verFactura?: boolean;
  nro_factura?: string;
  pagado?: number | boolean;
}

export interface DeudaClienteHouse {
  id: number;
  path: string;
  status: number;
  date: string;
  number: string;
  monto: Monto;
  tipocambio: Monto;
  id_banks: string;
  id_cuenta_pic: string;
  id_moneda_destino: number | string | null;
  monto_destino: Monto;
  comentario_usuario: string;
  [campo: string]: unknown;
}

export interface HouseIngreso {
  id_house?: number;
  id_orders?: number;
  id_correlativo?: Monto;
  id_cot?: number | string;
  id_quote: number;
  ruta_cotizacion: string;
  datosinstructivomanual: DatosInstructivoManual;
  correlativo?: Monto;
  quote?: string;
  tienefacturafiscal?: boolean | number;
  code_house?: string;
  consigner?: string;
  ingresos: IngresoDetalle[];
  debscliente: DeudaClienteHouse[];
  total_total_op_ingresos?: Monto;
  total_total_pr_ingresos?: Monto;
  totalpagadodolar?: Monto;
  isExpanded?: boolean;
  verFactura?: boolean;
  origin?: ExpenseOrigin;
  aduana_quote?: string | null;
  unified_with?: UnifiedWith | null;
  goods_taxes?: GoodsTax[];
  [campo: string]: unknown;
}

export interface IngresoForm {
  id: number | null;
  id_house?: number;
  id_orders?: number | null;
  id_correlativo?: Monto;
  concepto: string;
  statusCalcula: boolean;
  opcion: boolean | number | string | null | undefined;
  numero: string;
  fecha: string;
  monto_op: Monto;
  igv_op: Monto;
  total_op: Monto;
  monto_pr: Monto;
  igv_pr: Monto;
  total_pr: Monto;
  id_coins: number | string | null;
  tipocambio: Monto;
  consigner?: string;
  correlativo?: Monto;
  montoopview?: Monto;
  igvopview?: Monto;
  totalopview?: Monto;
  montoopcuentabanco?: Monto;
  igvopcuentabanco?: Monto;
  totalopcuentabanco?: Monto;
}

export interface FacturaEmitida {
  id: number;
  nro_factura: string;
  url_documento: string;
  total_monto: Monto;
  total_igv: Monto;
  total: Monto;
}

export interface DatosFacturaHouse {
  coins?: string;
  details?: unknown[];
  total?: string;
  url_logo?: string;
  total_igv?: string;
  total_monto?: string;
  nombreProforma?: string;
  impuesto?: string;
  [campo: string]: unknown;
}

export interface ProformaFiscalForm {
  id_consigner: string;
  nameconsigner: string;
  tipo_pago: string | number;
  nro_factura: string;
  fecha: string;
  archivo: string | number | null;
  id_master: string;
  id_correlativo: Monto | undefined;
  status?: number;
  id_house?: number;
}

export interface TipoPagoSolicitud {
  id: number;
  codigo: string;
  descripcion: string;
}

export type EstadoSolicitudPago = "LISTO" | "PENGER" | "PENADM" | "PAGADO" | "RECHAZADA";

export interface ConceptoSolicitudPago {
  id_egreso: number;
  concepto: string;
  monto_op: number;
  igv_op: number;
  total_op: number;
  totalopcuentabanco: number | null;
  montoopcuentabanco?: number | null;
  igvopcuentabanco?: number | null;
}

/** "Cliente Pagó" de una solicitud de pago: pagó todo, una parte o nada */
export type ClientePagoEstado = "SI" | "PARCIAL" | "NO";

export interface SolicitudPagoControl {
  // del instructivo (6.3): N.° de factura comercial, captura de datos bancarios y factura del proveedor
  instructivo?: ArchivosInstructivoSolicitud | null;
  /** solicitud del Reporte de Cuentas con varios expedientes: sus datos no se editan */
  multiexpedienteflag?: boolean;
  /** expedientes amarrados a la solicitud (solo la del reporte) */
  expedientes_solicitud?: string | null;
  id: number;
  id_master: number;
  expediente: string;
  cliente_pago?: ClientePagoEstado | null;
  id_proveedor: number;
  id_correlativo: number | null;
  proveedor: string;
  correlativo_proveedor: string | null;
  correlativo: string | null;
  monto: number | string;
  moneda: string | null;
  id_tipopago: number;
  codigo_tipopago: string;
  tipopago: string;
  banco: string | null;
  nrocuenta: string | null;
  beneficiario: string | null;
  codigopago: string | null;
  comentario: string | null;
  fechasolicitud: string;
  usuario_solicitud: string | null;
  aprobadoadministracionflag: boolean;
  fecha_aprobadoadministracion: string | null;
  usuario_aprobadoadministracion: string | null;
  aprobadogerenciaflag: boolean;
  fecha_aprobadogerencia: string | null;
  usuario_aprobadogerencia: string | null;
  pagadoflag: boolean;
  fechapago: string | null;
  usuario_pagado: string | null;
  fecha_registropago: string | null;
  /** hora del aviso del soporte de pago */
  fecha_aviso_soporte?: string | null;
  tiposoporte: number | null;
  soporte_path: string | null;
  soporte_nombre: string | null;
  codigo_estado: EstadoSolicitudPago;
  estado: string;
  orden: number;
  conceptos: ConceptoSolicitudPago[];
  /** Se genera al presionar Transferir */
  token?: string | null;
  /** Salida registrada en Bancos (table_pagoegresos) desde la solicitud */
  id_pagoegreso?: number | string | null;
  numerooperacion_pago?: string | null;
  /** Editado en Bancos: abono parcial / otro monto autorizado por un administrador (motivo del error) */
  editadobancoflag?: boolean | null;
  motivo_edicion_banco?: string | null;
  id_cuenta?: number | null;
  id_cuentasalida?: number | null;
  /** Rechazada por Administración o Gerencia: el solicitante la edita y la vuelve a enviar */
  rechazadoflag?: boolean;
  area_rechazo?: "ADM" | "GER" | null;
  usuario_rechazo?: string | null;
  fecha_rechazo?: string | null;
  motivo_rechazo?: string | null;
  /** Control de Gastos: Proveedor (true, funciona como el instructivo) | Operativo (false) */
  pagoproveedorflag?: boolean | null;
}

/** Datos de la solicitud para precargar Bancos > Nueva salida */
export interface SolicitudPagoTransferencia {
  id: number | string;
  id_master: number;
  expediente: string;
  id_proveedor: number;
  proveedor: string;
  id_correlativo: number;
  correlativo: string | null;
  monto: number | string;
  moneda: string | null;
  id_coins: number | null;
  fechapago: string | null;
  id_path_soporte: number | null;
  soporte_path: string | null;
  soporte_nombre: string | null;
  tiposoporte: number | null;
  comentario: string | null;
  /** Cuenta de la empresa (bank_details) elegida al solicitar */
  id_cuentasalida: number | null;
  /** Banco, N° de cuenta y moneda del proveedor indicados en la solicitud */
  id_banco_proveedor: number | null;
  nrocuenta_proveedor: string | null;
  id_coins_proveedor: number | null;
  /** Solicitud del Reporte de Cuentas por Pagar: varios expedientes amarrados con su monto */
  multiexpedienteflag?: boolean;
  expedientes?: ExpedienteAmarrado[] | null;
  /** Reporte de CxP Administrativas: sin expediente, con los documentos administrativos y su monto */
  administrativaflag?: boolean | null;
  documentos?: DocumentoAdminSolicitud[] | null;
}

/** Modo ver de una solicitud de pago (ojito) */
export interface PagoPendienteExpediente {
  id_proveedor: number;
  id_correlativo: number | null;
  proveedor: string;
  correlativo: string | null;
  moneda: string | null;
  total: number | string;
  total_pr: number | string;
  total_op: number | string;
  pagado: boolean;
  estado: string;
}

export interface SolicitudPagoDetalle {
  id: number;
  id_master: number;
  expediente: string;
  fechasolicitud: string;
  id_proveedor: number;
  proveedor: string;
  id_correlativo: number | null;
  correlativo: string | null;
  monto: number | string;
  moneda: string | null;
  codigo_tipopago: string | null;
  tipopago: string | null;
  banco: string | null;
  nrocuenta: string | null;
  beneficiario: string | null;
  codigopago: string | null;
  comentario: string | null;
  codigo_estado: EstadoBandejaSolicitudPago;
  estado: string;
  pagadoflag: boolean;
  fechapago: string | null;
  usuario_solicitud: string | null;
  usuario_aprobadoadministracion: string | null;
  fecha_aprobadoadministracion: string | null;
  usuario_aprobadogerencia: string | null;
  fecha_aprobadogerencia: string | null;
  clientes: string | null;
  pendientes: PagoPendienteExpediente[];
  /** Reporte de CxP Administrativas: documentos administrativos de la solicitud */
  administrativaflag?: boolean | null;
  documentos?: DocumentoAdminSolicitud[] | null;
  /** N° de expediente como sale en el PDF de pago (EXP 1747) */
  nro_master: string | null;
  moneda_cuenta: string | null;
  cci: string | null;
}

// Bancos > Solicitudes de Pago (bandeja paginada)
/** PAG: Solicitudes Pagadas (ya pasaron por Bancos) */
export type TabBandejaSolicitudPago = "PEN" | "PPG" | "REC" | "HIS" | "PAG";
export type EstadoBandejaSolicitudPago = EstadoSolicitudPago | "ELIMINADA";

export interface SolicitudPagoBandeja {
  /** solicitud del Reporte de Cuentas con varios expedientes: sus datos no se editan */
  multiexpedienteflag?: boolean;
  /** fecha de la salida / ingreso en Bancos (Fecha de Pago del Histórico y de Solicitudes Pagadas) */
  fecha_pago_banco?: string | null;
  /** hora en que se subió el soporte de pago y hora del aviso */
  fecha_soporte?: string | null;
  fecha_aviso_soporte?: string | null;
  /** expedientes amarrados a la solicitud (solo la del reporte) */
  expedientes_solicitud?: string | null;
  total: number | string;
  id: number;
  fechasolicitud: string;
  cliente_pago?: ClientePagoEstado | null;
  id_master: number;
  expediente: string;
  id_proveedor: number;
  proveedor: string;
  correlativo: string | null;
  monto: number | string;
  moneda: string | null;
  codigo_tipopago: string | null;
  tipopago: string | null;
  banco: string | null;
  nrocuenta: string | null;
  beneficiario: string | null;
  codigopago: string | null;
  comentario: string | null;
  codigo_estado: EstadoBandejaSolicitudPago;
  estado: string;
  usuario_solicitud: string | null;
  usuario_aprobadoadministracion: string | null;
  fecha_aprobadoadministracion: string | null;
  usuario_aprobadogerencia: string | null;
  fecha_aprobadogerencia: string | null;
  fechapago: string | null;
  soporte_path: string | null;
  numerooperacion_pago: string | null;
  /** Editado en Bancos: abono parcial / otro monto autorizado por un administrador (motivo del error) */
  editadobancoflag?: boolean | null;
  motivo_edicion_banco?: string | null;
  area_rechazo: "ADM" | "GER" | null;
  usuario_rechazo: string | null;
  fecha_rechazo: string | null;
  motivo_rechazo: string | null;
  usuario_anulado: string | null;
  fecha_anulado: string | null;
  id_correlativo: number | null;
  pagadoflag: boolean | null;
  id_pagoegreso: number | string | null;
  /** tiene el detalle del pago al proveedor del instructivo de Pricing (6.3) */
  pago_instructivoflag?: boolean | null;
  // del instructivo (6.3): N.° de factura comercial, captura de datos bancarios y factura del proveedor
  instructivo?: ArchivosInstructivoSolicitud | null;
  /** totales del proveedor en el expediente (tarjeta móvil) */
  total_pr?: number | string | null;
  total_op?: number | string | null;
  /** del Reporte de CxP Administrativas (documentos, sin expediente) */
  administrativaflag?: boolean | null;
  /** N.° de factura: documentos administrativos (serie-número) o facturas / proformas de Control de Gastos */
  nro_factura?: string | null;
  /** Control de Gastos: Proveedor (true, funciona como el instructivo) | Operativo (false) */
  pagoproveedorflag?: boolean | null;
  /** Debitado Banco: quién y cuándo confirmó que el monto salió del banco */
  debitadobancoflag?: boolean | null;
  usuario_debitobanco?: string | null;
  fecha_debitobanco?: string | null;
}

export interface OpcionFiltroSolicitudPago {
  tipo: "PROV" | "BANCO" | "METODO";
  valor: string;
  titulo: string;
}

export interface FiltrosBandejaSolicitudPago {
  /** parte del código del expediente */
  expediente: string;
  estado: EstadoBandejaSolicitudPago | null;
  id_proveedor: number | null;
  banco: string | null;
  tipopago: string | null;
  desde: string;
  hasta: string;
  // Histórico: "Proveedor cancelado" Sí / No (Sí = lo mismo que Pendiente de Pago)
  pendiente_pago: ("SI" | "NO")[];
  // Debitado / No debitado en el banco (con los dos o ninguno no filtra)
  debitado: ("SI" | "NO")[];
}
