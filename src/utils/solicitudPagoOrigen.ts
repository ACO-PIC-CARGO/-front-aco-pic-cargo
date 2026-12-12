// Bancos > Solicitudes de Pago: de dónde viene el pago y su N.° de factura a la vista.
import type { SolicitudPagoBandeja } from "@/types/billingEntries";

type OrigenFila = Pick<SolicitudPagoBandeja, "pago_instructivoflag" | "administrativaflag" | "nro_factura" | "instructivo">;

export interface TipoPagoSolicitud {
  clave: "SHIPPER" | "OPERATIVO" | "ADMINISTRATIVO";
  texto: string;
  detalle: string;
}

/** Shipper: viene del instructivo de Pricing (6.3) · Operativo: enviado desde Control de Gastos · Administrativo: Reporte de CxP Administrativas */
export function tipoPagoSolicitud(s: OrigenFila): TipoPagoSolicitud {
  if (s.administrativaflag) {
    return { clave: "ADMINISTRATIVO", texto: "Administrativo", detalle: "Pedido desde el Reporte de Cuentas por Pagar Administrativas" };
  }
  if (s.pago_instructivoflag) {
    return { clave: "SHIPPER", texto: "Pago Shipper", detalle: "Viene del instructivo de Pricing (pago al proveedor del shipper)" };
  }
  return { clave: "OPERATIVO", texto: "Operativo", detalle: "Enviado desde Control de Gastos" };
}

/** N.° de factura: la factura comercial del instructivo o, si no tiene, la(s) registrada(s) del proveedor */
export function nroFacturaSolicitud(s: OrigenFila): string {
  return (s.instructivo?.nro_factura || s.nro_factura || "").trim();
}
