import moment from "moment";
import { currencyFormat } from "@/utils/cotizacion";
import type { AduanaInstructivoData, SavedQuote } from "@/types/aduanaQuote";

const WARN_WHEN_DAYS_LEFT_BELOW = 16;

export const usedOptions = (quote: SavedQuote) => quote.options.filter((option) => option.selected);

/** The same checks the database makes before approving, so the user hears them before the instructivo. */
export function approvalBlocker(quote: SavedQuote, today: string): string | null {
  if (quote.approved_at) return "Esta cotización ya fue aprobada.";
  if (!quote.is_complete) return "Completa la cotización antes de aprobarla.";
  const used = usedOptions(quote);
  if (used.length !== 1) return "Marca una sola opción con «Usar» para aprobarla.";
  if (used[0]!.valid_until < today) return `La validez de la opción ${used[0]!.number} venció. Actualízala antes de aprobar.`;
  return null;
}

/** Days left counting today, when fewer than Pricing's 15-day margin remain; otherwise null. */
export function validityDaysLeftWhenShort(validUntil: string, today: string): number | null {
  const daysLeft = moment(validUntil, "YYYY-MM-DD").diff(moment(today, "YYYY-MM-DD"), "days") + 1;
  return daysLeft < WARN_WHEN_DAYS_LEFT_BELOW ? daysLeft : null;
}

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

/** The body Pricing's "quote_instructivo" PDF template reads, built from the used option of an Aduanas quote. */
export function instructivoPrintPayload(quote: SavedQuote, data: AduanaInstructivoData) {
  const option = usedOptions(quote)[0] ?? quote.options[0]!;
  const costs = option.lines.filter((line) => line.provider_id != null && line.cost_total > 0);
  const sales = option.lines.filter((line) => line.sale_total > 0);
  const taxes = option.goods_taxes.filter((tax) => tax.applied);
  const totalCosts = sum(costs.map((line) => line.cost_total));
  const totalSales = sum(sales.map((line) => line.sale_total));
  const totalTaxes = sum(taxes.map((tax) => tax.amount));
  const approved = Boolean(quote.approved_at);
  return {
    id_quote: Number(quote.id),
    nro_propuesta: option.number,
    nombre_archvivo: `INSTRUCTIVO_${quote.number}-A_${quote.client}`,
    expediente: `COTIZACIÓN ${quote.number}-A`,
    status: approved ? "Aprobado" : quote.status,
    aprobadoflag: approved,
    code_master: data.code_master ?? "",
    code_house: data.code_house ?? "",
    sentido: quote.modality,
    carga: quote.shipment,
    incoterms: quote.incoterm ?? "",
    origen: quote.port_origin ?? "",
    destino: quote.port_destination ?? "",
    nombre: quote.client,
    fiscal: quote.client,
    ruc: data.client_document ?? "",
    direccion: data.client_address ?? "",
    telefono: quote.client_phone ?? "",
    vendedor: quote.seller ?? "",
    proveedor: quote.supplier_name ?? "",
    tipoimportacionaduana: quote.regime ?? "",
    numerobultos: quote.packages,
    peso: quote.weight_kg,
    volumen: quote.volume_m3,
    containers: quote.containers.map((container) => ({ cantidad: container.quantity, name: container.name, description: container.name })),
    notas: [],
    listServiciosInstructivo: [...new Set(option.lines.map((line) => line.section_name))].map((name) => ({ name, status: "SI" })),
    listCostosInstructivo: [
      ...costs.map((line) => ({ proveedor: line.provider ?? "", service: line.concept, total: currencyFormat(line.cost_total) })),
      { proveedor: "TOTAL", service: "", total: currencyFormat(totalCosts) },
    ],
    listIngresosInstructivo: [
      ...sales.map((line) => ({ descripcion: line.concept, service: line.concept, igv: currencyFormat(0), total: currencyFormat(line.sale_total) })),
      { descripcion: "TOTAL", service: "", igv: currencyFormat(0), total: currencyFormat(totalSales) },
    ],
    listImpuestosInstructivo: [
      ...taxes.map((tax) => ({
        name: tax.definition.name,
        percentage: `${tax.rate ?? tax.definition.rate}%`,
        valor: currencyFormat(tax.amount),
      })),
      { name: "TOTAL", percentage: "", valor: currencyFormat(totalTaxes) },
    ],
    totalIngresos: currencyFormat(totalSales),
    totalCostos: currencyFormat(totalCosts),
    profit: currencyFormat(totalSales - totalCosts),
  };
}
