import type { FiltroExpedientesRaiz, TipoEmbarqueRaiz } from "@/types/app";

/** Filtros del panel compartido (Lista de Expedientes y Reporte Control de File), todos vacíos. */
export function filtroExpedientesVacio(): FiltroExpedientesRaiz {
  return {
    id_sentido: null,
    id_tipo_embarque: null as unknown as TipoEmbarqueRaiz,
    id_origen: null,
    id_destino: null,
    id_agente: null,
    id_operador: null,
    gestion: null,
    id_gestion_user: null,
    fecha_etd_desde: null,
    fecha_etd_hasta: null,
    fecha_eta_desde: null,
    fecha_eta_hasta: null,
    fecha_disp_desde: null,
    fecha_disp_hasta: null,
    salidaflag: null,
    llegadaflag: null,
    disponibilidadflag: null,
    status_operativo: "",
    status_administrativo: "",
  };
}

const vacio = (v: unknown) => (v === null || v === undefined ? "" : v);
// radios de estado: "0" abierto, "1" cerrado; "2" o vacío = todos
const estado = (v: unknown) => (v === 0 || v === 1 || v === "0" || v === "1" ? String(v) : "");

/** Cuántos filtros del panel están aplicados (los vacíos y "Todos" no cuentan): para el botón "Limpiar filtros". */
export function filtrosActivos(f: FiltroExpedientesRaiz | null | undefined): number {
  if (!f) return 0;
  const campos = Object.keys(filtroExpedientesVacio()) as (keyof FiltroExpedientesRaiz)[];
  return campos.filter((campo) => {
    const valor = f[campo] as unknown;
    if (campo === "status_operativo" || campo === "status_administrativo") return estado(valor) !== "";
    if (campo === "id_tipo_embarque") return !!(valor as { id?: unknown } | null)?.id;
    return valor !== null && valor !== undefined && valor !== "";
  }).length;
}

/** Parámetros que espera getControlFile / los PDF del reporte, a partir del panel. */
export function paramsControlFile(f: FiltroExpedientesRaiz): Record<string, unknown> {
  return {
    status_op: estado(f.status_operativo),
    status_admin: estado(f.status_administrativo),
    sentido: vacio(f.id_sentido),
    id_operativo: vacio(f.id_operador),
    desde: vacio(f.fecha_disp_desde),
    hasta: vacio(f.fecha_disp_hasta),
    salidaflag: f.salidaflag ?? null,
    llegadaflag: f.llegadaflag ?? null,
    disponibilidadflag: f.disponibilidadflag ?? null,
    id_tipo_embarque: vacio(f.id_tipo_embarque?.id),
    id_origen: vacio(f.id_origen),
    id_destino: vacio(f.id_destino),
    id_agente: vacio(f.id_agente),
    gestion: vacio(f.gestion),
    id_gestion_user: vacio(f.id_gestion_user),
    fecha_etd_desde: vacio(f.fecha_etd_desde),
    fecha_etd_hasta: vacio(f.fecha_etd_hasta),
    fecha_eta_desde: vacio(f.fecha_eta_desde),
    fecha_eta_hasta: vacio(f.fecha_eta_hasta),
    // solo para imprimir en el PDF ("Filtros aplicados")
    ...(f.nombres ?? {}),
  };
}
