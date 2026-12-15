// Solicitudes de Pago > "Imprimir Gerencia": factura o proforma + solicitud de pago + Control de Gastos + soporte bancario
// en un solo PDF. Se arma en segundo plano (como el reporte de Pricing) y al estar listo se abre la impresión.
import { requestQuoteReport } from "@/utils/quoteReportSocket";

export const imprimirGerencia = (idSolicitud: number) =>
  requestQuoteReport(
    { method: "get", url: `${import.meta.env.VITE_URL_MAIN}solicitud_pago_imprimir_gerencia/${idSolicitud}` },
    `SOLICITUD_PAGO_${idSolicitud}_GERENCIA.pdf`,
    { imprimir: true, titulo: "Preparando impresión para Gerencia" },
  );
