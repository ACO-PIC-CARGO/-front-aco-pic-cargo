import type { Amount, QuoteCargo, QuoteHeader, QuoteOption, QuoteTax } from "@/types/aduanaQuote";
import { PERCENT_CODES, filled, isWhole, toNumber } from "./aduanaQuoteQuantity";

const GOODS_COMPONENTS = ["FOB", "FREIGHT", "INSURANCE"];
const NEGATIVE = "Los montos, cantidades y tasas no pueden ser negativos.";

const negative = (value: Amount | undefined) => toNumber(value) < 0;

export const containerIds = (cargo: QuoteCargo) =>
  [...new Set(cargo.containers.map((container) => Number(container.container_id)).filter((id) => id > 0))].sort((a, b) => a - b);

/** What decides which catalog costs load; container quantities only change line quantities. */
export const routeKeyOf = (header: QuoteHeader, cargo: QuoteCargo, fcl: boolean) =>
  JSON.stringify([
    header.modality_id,
    header.shipment_id === null ? null : String(header.shipment_id),
    header.port_origin_id === null ? null : String(header.port_origin_id),
    header.port_destination_id === null ? null : String(header.port_destination_id),
    header.regime_id === null ? null : String(header.regime_id),
    fcl ? containerIds(cargo) : [],
  ]);

/** The first applied goods tax or percent concept in a selected option that needs FOB, freight and insurance. */
export const needsCif = (options: QuoteOption[]): string | null => {
  const selected = options.filter((option) => option.selected);
  const tax = selected
    .flatMap((option) => option.goods_taxes)
    .find((item) => item.applied && item.definition.base.some((row) => GOODS_COMPONENTS.includes(row.component)));
  if (tax) return tax.definition.name;
  const line = selected
    .flatMap((option) => option.lines)
    .find((item) => item.basis === "MULTIPLIER" && PERCENT_CODES.includes(String(item.multiplier_code)));
  return line ? line.concept : null;
};

const taxNegative = (tax: QuoteTax) => negative(tax.rate) || negative(tax.quantity) || negative(tax.manual_amount);

/** What keeps step 1 from continuing once its fields are valid. */
export const cargoProblem = (cargo: QuoteCargo, fcl: boolean): string | null => {
  if (fcl) {
    return cargo.containers.length ? null : "Agrega al menos un contenedor con el botón Agregar Contenedor antes de continuar.";
  }
  const captured = isWhole(cargo.packages) && [cargo.packages, cargo.weight_kg, cargo.volume_m3].every((value) => toNumber(value) > 0);
  return captured ? null : "Ingresa bultos, peso y volumen y pulsa AGREGAR antes de continuar.";
};

/** What blocks any save, draft or complete: negative values, or an option with decimal transit days, no validity or a blank concept. */
export const valuesProblem = (options: QuoteOption[], cargo: QuoteCargo): string | null => {
  const cargoValues = [cargo.packages, cargo.weight_kg, cargo.volume_m3, cargo.fob, cargo.freight, cargo.insurance];
  const lineNegative = options.some((option) =>
    option.lines.some(
      (line) =>
        [line.quantity, line.unit_cost, line.unit_sale, line.minimum].some(negative) || line.taxes.some(taxNegative),
    ),
  );
  const goodsNegative = options.some((option) => option.goods_taxes.some(taxNegative) || negative(option.transit_days));
  if (cargoValues.some(negative) || lineNegative || goodsNegative) return NEGATIVE;
  const decimalTransit = options.find((option) => filled(option.transit_days) && !isWhole(option.transit_days));
  if (decimalTransit) return `El tiempo de tránsito de la opción ${decimalTransit.number} debe ser un número entero de días.`;
  const undated = options.find((option) => !filled(option.valid_until));
  if (undated) return `Elige la vigencia de la opción ${undated.number}.`;
  const unnamed = options.find((option) => option.lines.some((line) => !filled(line.concept)));
  return unnamed ? `Escribe el concepto de todos los costos de la opción ${unnamed.number}.` : null;
};

export const completeProblem = (options: QuoteOption[], cargo: QuoteCargo, today: string): string | null => {
  const selected = options.filter((option) => option.selected);
  if (!selected.length) return "Deja al menos una opción marcada con Usar.";
  const empty = selected.find((option) => !option.lines.length);
  if (empty) return `Agrega al menos un costo a la opción ${empty.number} antes de guardar la cotización.`;
  const past = selected.find((option) => option.valid_until < today);
  if (past) return `La vigencia de la opción ${past.number} ya pasó. Elige una fecha desde hoy.`;
  const neededBy = needsCif(options);
  const hasCif = toNumber(cargo.fob) > 0 && filled(cargo.freight) && filled(cargo.insurance);
  return neededBy && !hasCif ? `Escribe el FOB, el flete y el seguro: los necesita ${neededBy}.` : null;
};
