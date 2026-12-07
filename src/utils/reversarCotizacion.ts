import Swal from "sweetalert2";
import { request } from "@/utils/request";

// Pregunta y reversa una cotización aprobada: la desasocia del house, anula (lógicamente) sus ingresos / costos
// y la deja sin aprobar. Devuelve true si se reversó.
export async function reversarCotizacion(
  idQuote: number | string,
  quote?: string | number | null,
  path = "reversar_cotizacion",
  consolidatedAduanaCode?: string | null,
): Promise<boolean> {
  const answer = await Swal.fire({
    icon: "warning",
    title: "¿Desea reversar la aprobación?",
    html:
      `La cotización${quote ? ` <b>${quote}</b>` : ""} se desasociará del house, se anularán sus ingresos y costos ` +
      "en Control de Gastos y quedará sin aprobar." +
      (consolidatedAduanaCode
        ? ` La cotización de Aduanas <b>${consolidatedAduanaCode}</b>, consolidada con ella, también quedará sin aprobar.`
        : ""),
    showCancelButton: true,
    confirmButtonText: "Sí, reversar aprobación",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e65359",
    allowOutsideClick: false,
    allowEnterKey: false,
  });
  if (!answer.isConfirmed) return false;

  Swal.fire({ title: "Reversando cotización", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  const res = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + path,
    headers: { "Content-Type": "application/json" },
    data: { id_quote: idQuote },
  });
  await Swal.fire({
    icon: res.estadoflag ? "success" : "warning",
    title: res.estadoflag ? "Aprobación reversada" : "No se pudo reversar la aprobación",
    text: res.mensaje,
  });
  return !!res.estadoflag;
}

// "Nuevo Pago" del instructivo (2.º, 3.º…): se reversa solo su correlativo (ingresos y costos), la aprobación sigue.
export async function reversarPagoAdicional(p: { id_house: number; id_correlativo: number; numero: number; correlativo: string }): Promise<boolean> {
  const answer = await Swal.fire({
    icon: "warning",
    title: `¿Reversar el Pago N° ${p.numero}?`,
    html:
      `Se anularán los ingresos y costos del <b>correlativo ${p.correlativo}</b> para que lo vuelvan a registrar desde el instructivo. ` +
      "La aprobación de la cotización y los demás correlativos no cambian.",
    showCancelButton: true,
    confirmButtonText: "Sí, reversar correlativo",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#e65359",
    allowOutsideClick: false,
    allowEnterKey: false,
  });
  if (!answer.isConfirmed) return false;

  Swal.fire({ title: `Reversando el correlativo ${p.correlativo}`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  const res = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "reversar_pago_adicional",
    headers: { "Content-Type": "application/json" },
    data: { id_house: p.id_house, id_correlativo: p.id_correlativo },
  });
  const fila = (res.data as { estadoflag?: boolean; mensaje?: string }[] | undefined)?.[0];
  const ok = !!res.estadoflag && fila?.estadoflag !== false;
  await Swal.fire({
    icon: ok ? "success" : "warning",
    title: ok ? "Correlativo reversado" : "No se pudo reversar el correlativo",
    text: fila?.mensaje || res.mensaje,
  });
  return ok;
}
