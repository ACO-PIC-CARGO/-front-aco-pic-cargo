// Solicitudes de Pago: de dónde viene el pago (Proveedor / Operativo / Administrativo) y su N.° de factura a la vista.
import type { SolicitudPagoBandeja } from "@/types/billingEntries";

type OrigenFila = Partial<
  Pick<SolicitudPagoBandeja, "pago_instructivoflag" | "pagoproveedorflag" | "administrativaflag" | "nro_factura" | "instructivo">
>;

export interface TipoPagoSolicitud {
  clave: "PROVEEDOR" | "OPERATIVO" | "ADMINISTRATIVO";
  texto: string;
  detalle: string;
}

/**
 * Pago a Proveedor: viene del instructivo de Pricing (6.3) o se eligió "Proveedor" al solicitar en Control de Gastos.
 * Funciona como el del instructivo: muestra el pago del cliente (Ver Pago del Cliente / Confirmar Ingresos).
 */
export const esPagoProveedor = (s: OrigenFila) => !!(s.pago_instructivoflag || s.pagoproveedorflag);

/** Proveedor (instructivo o elegido) · Operativo (Control de Gastos) · Administrativo (Reporte de CxP Administrativas) */
export function tipoPagoSolicitud(s: OrigenFila): TipoPagoSolicitud {
  if (s.administrativaflag) {
    return { clave: "ADMINISTRATIVO", texto: "Administrativo", detalle: "Pedido desde el Reporte de Cuentas por Pagar Administrativas" };
  }
  if (esPagoProveedor(s)) {
    return {
      clave: "PROVEEDOR",
      texto: "Proveedor",
      detalle: s.pago_instructivoflag ? "Viene del instructivo de Pricing" : "Elegido como Proveedor al solicitar en Control de Gastos",
    };
  }
  return { clave: "OPERATIVO", texto: "Operativo", detalle: "Enviado desde Control de Gastos como gasto operativo" };
}

/** N.° de factura: la factura comercial del instructivo o, si no tiene, la(s) registrada(s) del proveedor */
export function nroFacturaSolicitud(s: OrigenFila): string {
  return (s.instructivo?.nro_factura || s.nro_factura || "").trim();
}
