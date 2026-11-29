import http from "@/api/http";
import type { ApiResponse } from "@/types/api";

// Aviso que llega al subir / eliminar el soporte de pago de una solicitud (Bancos > Solicitudes de Pago)
export const SOPORTE_PAGO_AVISO_EVENT = "aviso-soporte-pago";
// ?paso=pago-proveedor en verQuote/:id/5 abre directo el paso "Pago a proveedor" del instructivo
export const PASO_PAGO_PROVEEDOR_QUERY = "pago-proveedor";

export type TipoAvisoSoporte = "SOPORTE_SUBIDO" | "SOPORTE_ELIMINADO";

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

export async function listarSoportesPagoProveedor(quoteId: number | string): Promise<SoportePagoProveedor[]> {
  const { data } = await http<ApiResponse<SoportePagoProveedor[]>>({
    method: "get",
    url: url(`quote_pago_proveedor_soportes/${quoteId}`),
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
