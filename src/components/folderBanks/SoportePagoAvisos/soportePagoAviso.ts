import http from "@/api/http";
import type { ApiResponse } from "@/types/api";
import { instructivoSupportsPath, type InstructivoQuoteKind } from "@/utils/instructivoEndpoints";

// Aviso que llega al subir / eliminar el soporte de pago de una solicitud (Bancos > Solicitudes de Pago)
export const SOPORTE_PAGO_AVISO_EVENT = "aviso-soporte-pago";

// SOPORTE_*: pago a proveedor (fase 2); PAGO_SOLICITADO: solicitud de pago (fase 1);
// COBRO_SOLICITADO / COBRO_CONFIRMADO: solicitud de confirmación de ingreso (fase 1) e ingreso confirmado (fase 2).
// Los destinatarios salen de EMPRESA Y USUARIO > Configuración de notificaciones.
export type TipoAvisoSoporte = "SOPORTE_SUBIDO" | "SOPORTE_ELIMINADO" | "PAGO_SOLICITADO" | "COBRO_SOLICITADO" | "COBRO_CONFIRMADO"
  // a quien rechazó: editaron un documento en "Pagos hechos" y la solicitud volvió a Solicitado
  | "MODIFICADA_CLIENTE" | "MODIFICADA_PAGO" | "MODIFICADA_FACTURA" | "MODIFICADA_BANCOS";

export const esAvisoModificada = (tipo: string) => tipo.startsWith("MODIFICADA_");

export interface SoportePagoAviso {
  aviso_id: number | string;
  tipo: TipoAvisoSoporte;
  branch_id: number;
  solicitud_id: number;
  quote_id: number | null;
  quote_code: string | null;
  cliente: string | null;
  expediente: string | null;
  house: string | null;
  proveedor: string | null;
  monto: number | string | null;
  moneda: string | null;
  fechapago: string | null;
  usuario: string | null;
  created_at: string;
  /** soporte vigente: null si se eliminó (o en el aviso de eliminación); en cobros, el voucher o el soporte bancario */
  soporte_path?: string | null;
  /** solicitud de cobro (SC-...) en los avisos de Ingresos */
  codigo_cobro?: string | null;
}

// Paso 12 del instructivo: un renglón por solicitud con soporte de pago
export interface SoportePagoProveedor {
  id: number;
  proveedor: string | null;
  expediente: string | null;
  monto: number | string;
  moneda: string | null;
  fechapago: string | null;
  soporte_path: string;
  usuario_pagado: string | null;
  fecha_registropago: string | null;
  banco_salida: string | null;
  cuenta_salida: string | null;
  codigopago: string | null;
}

const url = (path: string) => `${import.meta.env.VITE_URL_MAIN}${path}`;

export async function listarAvisosSoportePago(): Promise<SoportePagoAviso[]> {
  const { data } = await http<ApiResponse<SoportePagoAviso[]>>({ method: "get", url: url("solicitud_pago_avisos/pendientes") });
  return data.estadoflag ? data.data : [];
}

export async function marcarAvisoSoportePagoVisto(avisoId: number | string): Promise<void> {
  await http({ method: "put", url: url(`solicitud_pago_avisos/${avisoId}/visto`) });
}

export async function listarSoportesPagoProveedor(
  quoteId: number | string,
  kind: InstructivoQuoteKind = "PRICING",
): Promise<SoportePagoProveedor[]> {
  const { data } = await http<ApiResponse<SoportePagoProveedor[]>>({
    method: "get",
    url: url(instructivoSupportsPath(kind, quoteId)),
  });
  return data.estadoflag ? data.data : [];
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// "2026-11-27" → "27-Nov-2026" (mismo formato que la bandeja de solicitudes)
export function fechaCorta(valor: string | null | undefined): string {
  if (!valor) return "—";
  const [anio, mes, dia] = valor.slice(0, 10).split("-");
  const hora = valor.slice(11, 16);
  return `${dia}-${MESES[Number(mes) - 1]}-${anio}${hora ? ` ${hora}` : ""}`;
}

export function montoConMoneda(monto: number | string | null | undefined, moneda: string | null | undefined): string {
  const valor = Number(monto || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return moneda ? `${valor} ${moneda}` : valor;
}
