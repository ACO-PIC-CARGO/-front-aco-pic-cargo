import type { QuoteContainerLine, QuoteUpdateComparisonRow } from "@/types/quoteUpdateRequest";

export const COMPARISON_LABELS: Record<QuoteUpdateComparisonRow["key"], { quoted: string; requested: string; difference: string }> = {
  peso: { quoted: "Peso en Cotización (kg)", requested: "Peso Final (kg)", difference: "Diferencia de Peso (kg)" },
  volumen: { quoted: "Volumen en Cotización (m³)", requested: "Volumen Final (m³)", difference: "Diferencia de Volumen (m³)" },
  monto: {
    quoted: "Valor de Mercancía en Cotización (USD)",
    requested: "Valor Actual de Mercancía (USD)",
    difference: "Diferencia de Valor de Mercancía (USD)",
  },
};

const DECIMALS: Record<QuoteUpdateComparisonRow["key"], number> = { peso: 2, volumen: 3, monto: 2 };

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export const formatAmount = (value: unknown, decimals = 2): string => {
  const number = toNumber(value);
  return number === null ? "—" : number.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const signed = (value: number, decimals: number): string => `${value > 0 ? "+" : ""}${formatAmount(value, decimals)}`;

export const comparisonRow = (key: QuoteUpdateComparisonRow["key"], original: unknown, requested: unknown): QuoteUpdateComparisonRow => {
  const decimals = DECIMALS[key];
  const before = toNumber(original);
  const after = toNumber(requested);
  const difference = before !== null && after !== null ? Number((after - before).toFixed(decimals)) : null;
  return {
    key,
    original: formatAmount(before, decimals),
    requested: formatAmount(after, decimals),
    difference: difference === null ? "—" : signed(difference, decimals),
    changed: difference !== null && difference !== 0,
  };
};

export interface ContainerComparisonRow {
  id_containers: number;
  name: string;
  original: number;
  requested: number;
  difference: string;
  changed: boolean;
}

// FCL: one row per container type in the quote or in the request.
export const containerRows = (
  original: QuoteContainerLine[] | null | undefined,
  requested: QuoteContainerLine[] | null | undefined,
): ContainerComparisonRow[] => {
  const rows = new Map<number, ContainerComparisonRow>();
  const row = (line: QuoteContainerLine) =>
    rows.get(line.id_containers) ??
    rows.set(line.id_containers, { id_containers: line.id_containers, name: line.name, original: 0, requested: 0, difference: "0", changed: false }).get(line.id_containers)!;
  (original ?? []).forEach((line) => (row(line).original += Number(line.cantidad) || 0));
  (requested ?? []).forEach((line) => (row(line).requested += Number(line.cantidad) || 0));
  return [...rows.values()].map((item) => {
    const difference = item.requested - item.original;
    return { ...item, difference: `${difference > 0 ? "+" : ""}${difference}`, changed: difference !== 0 };
  });
};

export const containersLabel = (lines: QuoteContainerLine[] | null | undefined): string =>
  (lines ?? [])
    .filter((line) => Number(line.cantidad) > 0)
    .map((line) => `${line.cantidad} × ${line.name}`)
    .join(", ") || "—";
