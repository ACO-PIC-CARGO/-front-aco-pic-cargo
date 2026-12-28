import { defineStore } from "pinia";
import { ref } from "vue";
import { hasFailed, request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";

// Bancos > COBROS CON TARJETA (Banco General / Cybersource). No tiene relación con el plan de ACO (Paddle).

export interface Cobro {
  id: number;
  codigo: string;
  descripcion: string;
  cliente_nombre: string | null;
  cliente_correo: string | null;
  referencia: string | null;
  monto: string;
  moneda: string;
  pagadoflag: boolean;
  rechazadoflag: boolean;
  en_procesoflag: boolean;
  status: boolean;
  respuesta_estado: string | null;
  respuesta_mensaje: string | null;
  pagado_at: string | null;
  created_at: string;
  creado_por: string | null;
}

export interface NuevoCobro {
  descripcion: string;
  cliente_nombre: string;
  cliente_correo: string;
  referencia: string;
  monto: string;
  moneda: string;
}

export interface PasarelaConfig {
  habilitado: boolean;
  monedas: string[];
  mensaje: string | null;
}

export interface CobroIniciado {
  codigo: string;
  descripcion: string;
  monto: string;
  moneda: string;
  captureContext: string;
}

export interface ResultadoPago {
  codigo: string;
  pagado: boolean;
  rechazado: boolean;
  estado: string;
}

export type EstadoCobro = "pagado" | "rechazado" | "anulado" | "en_proceso" | "revision" | "pendiente";

export const estadoCobro = (cobro: Cobro): EstadoCobro => {
  if (cobro.pagadoflag) return "pagado";
  if (!cobro.status) return "anulado";
  if (cobro.en_procesoflag) return "en_proceso";
  if ((cobro.respuesta_estado ?? "").includes("REVIEW")) return "revision";
  if (cobro.rechazadoflag) return "rechazado";
  return "pendiente";
};

/** Charges still open to a card payment: pending or declined (a new card can be tried). */
export const sePuedeCobrar = (cobro: Cobro) => ["pendiente", "rechazado"].includes(estadoCobro(cobro));

export const usePasarelaCobrosStore = defineStore("pasarelaCobros", () => {
  const cobros = ref<Cobro[]>([]);
  const config = ref<PasarelaConfig>({ habilitado: false, monedas: [], mensaje: null });

  async function loadConfig(): Promise<void> {
    const response = await request<PasarelaConfig>({ method: "get", url: "pasarela_cobros/config" });
    if (!hasFailed(response) && response.data[0]) config.value = response.data[0];
  }

  async function loadCobros(filtro: { desde: string | null; hasta: string | null }): Promise<string | null> {
    const response = await request<Cobro>({ method: "get", url: "pasarela_cobros", params: filtro });
    if (hasFailed(response)) return response.mensaje;
    cobros.value = response.data;
    return null;
  }

  const createCobro = (cobro: NuevoCobro): Promise<ApiResponse<{ id: number; codigo: string }[]>> =>
    request<{ id: number; codigo: string }>({ method: "post", url: "pasarela_cobros", data: cobro });

  const startCobro = (codigo: string): Promise<ApiResponse<CobroIniciado[]>> =>
    request<CobroIniciado>({ method: "post", url: `pasarela_cobros/${encodeURIComponent(codigo)}/iniciar` });

  const payCobro = (codigo: string, transientToken: string): Promise<ApiResponse<ResultadoPago[]>> =>
    request<ResultadoPago>({ method: "post", url: `pasarela_cobros/${encodeURIComponent(codigo)}/pagar`, data: { transientToken } });

  const releaseCobro = (codigo: string): Promise<ApiResponse> =>
    request({ method: "post", url: `pasarela_cobros/${encodeURIComponent(codigo)}/liberar` });

  const cancelCobro = (codigo: string): Promise<ApiResponse> =>
    request({ method: "post", url: `pasarela_cobros/${encodeURIComponent(codigo)}/anular` });

  return { cobros, config, loadConfig, loadCobros, createCobro, startCobro, payCobro, releaseCobro, cancelCobro };
});
