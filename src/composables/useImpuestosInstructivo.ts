import { usePricingStore } from "@/stores/pricing";
import { useCotizacionCalculos } from "@/composables/useCotizacionCalculos";
import { calcularImpuestos } from "@/utils/cotizacion";
import { blockTaxRows } from "@/components/quoteConsolidation/quoteConsolidationBlock";

export interface FilaImpuestoInstructivo {
  codigo: string;
  descripcion: string;
  porcentaje: string;
  monto: number;
  /** FOB, flete, seguro y CIF: base del cálculo, no suman al total */
  base: boolean;
}

/** Concepto que se registra en ingresos y costos (proveedor SUNAT) al aprobar una cotización Grupal. */
export const CONCEPTO_IMPUESTO_ADUANA = "IMPUESTO DE LA ADUANA";

const numero = (valor: unknown) => {
  const n = Number(String(valor ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

// Impuestos de aduana de una opción de la cotización, tal como los muestra el instructivo (04 Resumen financiero).
export function useImpuestosInstructivo() {
  const pricingStore = usePricingStore();
  const { calcularTotalFleteVentaPorOpcion } = useCotizacionCalculos();

  const conImpuestos = () =>
    pricingStore.aduanaBlock
      ? blockTaxRows(pricingStore.aduanaBlock).length > 0
      : pricingStore.listServices.some((servicio) => String(servicio.code_service) === "15" && (servicio.status === true || servicio.status === 1));

  function filasImpuestos(nroPropuesta: number | string | undefined): FilaImpuestoInstructivo[] {
    if (pricingStore.aduanaBlock) return blockTaxRows(pricingStore.aduanaBlock);
    const opcion = pricingStore.opcionCostos.find((item) => String(item.nro_propuesta) === String(nroPropuesta));
    if (!conImpuestos() || !opcion) return [];
    const totalFlete = calcularTotalFleteVentaPorOpcion({ listCostos: opcion.listCostos });
    return (opcion.listImpuestos ?? [])
      .filter((item) => /^(0[1-9]|1[0-2])$/.test(String(item.codigo)))
      .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)))
      .map((item) => ({
        codigo: String(item.codigo),
        descripcion: String(item.descripcion ?? ""),
        porcentaje: ["01", "02", "04"].includes(String(item.codigo)) ? "—" : `${numero(item.codigo01)}%`,
        monto: numero(calcularImpuestos({
          impuestos: opcion.listImpuestos,
          item,
          totalFlete,
          datosPrincipales: pricingStore.datosPrincipales,
        })),
        base: Number(item.codigo) <= 4,
      }));
  }

  /** Total de impuestos (sin la base FOB / flete / seguro / CIF), redondeado a 2 decimales. */
  const totalImpuestos = (nroPropuesta: number | string | undefined) =>
    Math.round(filasImpuestos(nroPropuesta).filter((item) => !item.base).reduce((suma, item) => suma + item.monto, 0) * 100) / 100;

  return { conImpuestos, filasImpuestos, totalImpuestos };
}
