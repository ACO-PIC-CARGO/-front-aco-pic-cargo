import type { FiltroExpedientesRaiz, TipoEmbarqueRaiz } from "@/types/app";
import { filtroExpedientesVacio } from "@/components/filtros/filtroExpedientes";

// Listado de houses: el mismo panel de filtros que la Lista de Expedientes, más Exp. Máster y Cliente del House.
export const emptyHouseFilter = (): FiltroExpedientesRaiz => ({
  ...filtroExpedientesVacio(),
  id_master: null,
  id_cliente: null,
  status_operativo: "2",
  status_administrativo: "2",
});

// estado del máster: "0" abierto, "1" cerrado; "2" (Todos) no se envía
const estado = (value: unknown) => (value === 0 || value === 1 || value === "0" || value === "1" ? String(value) : null);

export const houseListParams = (filter: FiltroExpedientesRaiz): Record<string, unknown> => {
  const params: Record<string, unknown> = {
    id_master: filter.id_master,
    id_modality: filter.id_sentido,
    id_shipment: (filter.id_tipo_embarque as TipoEmbarqueRaiz | null)?.id,
    id_origin: filter.id_origen,
    id_destino: filter.id_destino,
    id_cliente: filter.id_cliente,
    fecha_etd_desde: filter.fecha_etd_desde,
    fecha_etd_hasta: filter.fecha_etd_hasta,
    fecha_eta_desde: filter.fecha_eta_desde,
    fecha_eta_hasta: filter.fecha_eta_hasta,
    // filtros del máster del house
    id_agente: filter.id_agente,
    id_operador: filter.id_operador,
    gestion: filter.gestion,
    id_gestion_user: filter.id_gestion_user,
    fecha_disp_desde: filter.fecha_disp_desde,
    fecha_disp_hasta: filter.fecha_disp_hasta,
    salidaflag: filter.salidaflag,
    llegadaflag: filter.llegadaflag,
    disponibilidadflag: filter.disponibilidadflag,
    status_op: estado(filter.status_operativo),
    status_adm: estado(filter.status_administrativo),
  };
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== ""));
};
