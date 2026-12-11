// Ojo de la columna "Expediente" de las solicitudes de pago / cobro: abre en otra pestaña el Control de Gastos
// del expediente o, si es administrativa, el documento de Cuentas por Pagar / por Cobrar.
import Swal from "sweetalert2";
import { request } from "@/utils/request";
import { sessionBranchId } from "@/utils/sesion";
import type { DocumentoAdminSolicitud, TipoSolicitudReporte } from "@/types/solicitudReporte";

export const urlExpediente = (idMaster: number | string) =>
  `/home/folderBilling/editControlGastos/view/${idMaster}/${sessionBranchId()}`;

export const urlDocumentoAdmin = (tipo: TipoSolicitudReporte, idDocumento: number | string) =>
  tipo === "cobro" ? `/home/viewAccountPaysCxC/${idDocumento}` : `/home/folderModulesPays/viewAccountPays/${idDocumento}`;

export function abrirExpediente(idMaster: number | string | null | undefined) {
  if (!Number(idMaster)) return;
  window.open(urlExpediente(idMaster as number), "_blank");
}

export function abrirDocumentoAdmin(tipo: TipoSolicitudReporte, idDocumento: number | string) {
  window.open(urlDocumentoAdmin(tipo, idDocumento), "_blank");
}

// Administrativa con un documento: se busca el documento de la solicitud y se abre su CxP / CxC.
// La pestaña se abre antes de la consulta para que el navegador no la bloquee.
export async function abrirAdministrativaDeSolicitud(tipo: TipoSolicitudReporte, idSolicitud?: number | null, codigo?: string | null) {
  const pestana = window.open("", "_blank");
  const response = await request<{ documentos: DocumentoAdminSolicitud[] | null }>({
    method: "get",
    url: tipo === "cobro"
      ? `${import.meta.env.VITE_URL_MAIN}solicitud_cobro_ver/${encodeURIComponent(codigo ?? "")}`
      : `${import.meta.env.VITE_URL_MAIN}solicitud_pago_ver/${idSolicitud}`,
  });
  const documento = response.estadoflag ? response.data[0]?.documentos?.[0] : null;
  if (!documento) {
    pestana?.close();
    Swal.fire({ icon: "warning", text: response.mensaje || "No se encontró el documento de la solicitud." });
    return;
  }
  const url = urlDocumentoAdmin(tipo, documento.id_admininvoice);
  if (pestana) pestana.location.href = url;
  else window.open(url, "_blank");
}
