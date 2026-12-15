import axios from "@/api/http";

type Id = number | string | null | undefined;

export interface ReemplazoAprobacion {
  id_master: Id;
  id_house?: Id;
  id_opcion?: Id;
  id_opcion_house?: Id;
}

/**
 * Al aprobar con «Reemplazar» (montos del house o costos del master) no se puede dar de baja lo ya trabajado:
 * proformas/facturas emitidas o montos en Operaciones. Devuelve el aviso a mostrar, o "" si se puede aprobar.
 */
export async function validarReemplazoAprobacion(opciones: ReemplazoAprobacion): Promise<string> {
  const reemplazaHouse = String(opciones.id_opcion_house ?? "") === "1" && Number(opciones.id_house) > 0;
  const reemplazaCostos = String(opciones.id_opcion ?? "") === "1";
  if (!reemplazaHouse && !reemplazaCostos) return "";

  const { data: res } = await axios.get(import.meta.env.VITE_URL_MAIN + "validar_reemplazo_aprobacion", {
    params: {
      id_master: opciones.id_master || null,
      id_house: Number(opciones.id_house) || null,
      id_opcion: reemplazaCostos ? 1 : null,
      id_opcion_house: reemplazaHouse ? 1 : null,
    },
  });
  return res?.estadoflag ? String(res.mensaje || "No se puede reemplazar: el expediente ya tiene montos en Operaciones.") : "";
}
