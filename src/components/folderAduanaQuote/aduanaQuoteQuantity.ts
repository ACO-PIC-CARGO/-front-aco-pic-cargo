import type { ChargeBasis } from "@/types/aduanaCatalog";
import type { Amount, Id, QuoteCargo, QuoteMultiplier } from "@/types/aduanaQuote";

export const toNumber = (value: Amount | undefined) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

export const filled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
export const isWhole = (value: unknown) => filled(value) && Number.isInteger(Number(value));

export const roundQuantity = (value: number) => Math.round(value * 10000) / 10000;

/** Multipliers charged as a percent of the goods value; their quantity is the base over 100. */
export const PERCENT_CODES = ["5", "13", "14", "15"];
const VOLUMETRIC_FACTOR = 166.66;

export interface QuantityBasis {
  basis: ChargeBasis;
  multiplier_code: string | null;
  included_lines: number | null;
  quantity: Amount;
}

export const multiplierFor = (multipliers: QuoteMultiplier[], code: string, shipmentId: Id | null) =>
  multipliers.find((item) => item.code === code && String(item.id_shipment) === String(shipmentId)) ?? null;

/** How many times a line's price is charged, mirroring Pricing's calcularFac and calcularValor. */
export function quantityFor(line: QuantityBasis, cargo: QuoteCargo, multipliers: QuoteMultiplier[], shipmentId: Id | null): number {
  if (line.basis === "QUANTITY") return toNumber(line.quantity);
  if (line.basis === "TARIFF_LINE") return Math.max(toNumber(cargo.tariff_lines) - toNumber(line.included_lines), 0);

  const code = String(line.multiplier_code ?? "");
  const multiplier = multiplierFor(multipliers, code, shipmentId);
  if (multiplier && multiplier.id_container !== null) {
    const row = cargo.containers.find((container) => String(container.container_id) === String(multiplier.id_container));
    return row ? toNumber(row.quantity) : 0;
  }

  const kg = toNumber(cargo.weight_kg);
  const m3 = toNumber(cargo.volume_m3);
  const tons = kg / 1000;
  const valueWithFreight = toNumber(cargo.fob) + toNumber(cargo.freight);
  switch (code) {
    case "1":
      return toNumber(multiplier?.valor) || 1;
    case "2":
      return roundQuantity(m3);
    case "3":
      return roundQuantity(Math.max(tons, m3));
    case "4":
      return roundQuantity(tons);
    case "6":
      return roundQuantity(Math.max(m3 * VOLUMETRIC_FACTOR, kg));
    case "18":
      return roundQuantity(kg);
    case "24":
      return roundQuantity(m3 < 15 ? tons : Math.max(tons, m3 / 3, 1));
    case "5":
    case "13":
      return roundQuantity(valueWithFreight / 100);
    case "14":
    case "15":
      return roundQuantity((valueWithFreight + toNumber(cargo.insurance)) / 100);
    default:
      return 1;
  }
}
