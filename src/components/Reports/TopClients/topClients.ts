// GERENCIA > REPORTES > Top clientes: ranking por embarques (houses) y utilidad del Control de Gastos (Operaciones).

export interface TopClientRow {
  id_client: number | null;
  client: string;
  document: string;
  shipments: number;
  income_pr?: number | string;
  cost_pr?: number | string;
  income_op?: number | string;
  cost_op?: number | string;
  profit_pr: number | string;
  profit_op: number | string;
  last_shipment: string | null;
}

// Un expediente (house) del cliente con su ingreso y costo del Control de Gastos (detalle de la fila).
export interface TopClientShipment {
  id_client: number | null;
  id_master: number;
  id_branch: number;
  code_master: string;
  code_house: string;
  fecha: string | null;
  income_pr: number | string;
  cost_pr: number | string;
  income_op: number | string;
  cost_op: number | string;
  profit_pr?: number | string;
  profit_op: number | string;
  /** Houses del expediente (más de 1 = Grupal) y la parte de los costos del expediente que le toca al cliente. */
  houses_master?: number;
  reparto_pct?: number | string | null;
  reparto?: "contenedores" | "volumen" | "partes iguales" | null;
}

export interface RankedClient {
  rank: number;
  id: string;
  // id del cliente para pedir sus expedientes (0 = houses sin cliente)
  clientKey: number;
  client: string;
  document: string;
  shipments: number;
  /** Profit de Pricing */
  profitPr: number;
  /** Profit de Operaciones (la "Utilidad") */
  profit: number;
  lastShipment: string;
}

export type TopClientsOrder = "shipments" | "profitPr" | "profit" | "lastShipment";
export type SortDirection = "desc" | "asc";

export const ORDER_OPTIONS: { value: TopClientsOrder; title: string; icon: string }[] = [
  { value: "shipments", title: "Cantidad de embarques", icon: "mdi-chart-bar" },
  { value: "profitPr", title: "Profit PR", icon: "mdi-database-outline" },
  { value: "profit", title: "Profit OP", icon: "mdi-database-outline" },
];

export const PAGE_SIZES = [10, 25, 50, 100];

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

const toNumber = (value: number | string | null | undefined): number => Number(value) || 0;

const compare = (a: RankedClient, b: RankedClient, order: TopClientsOrder): number =>
  order === "lastShipment" ? a.lastShipment.localeCompare(b.lastShipment) : a[order] - b[order];

// Ordena por el criterio elegido; empata por embarques, utilidad y nombre. El # sigue ese orden.
export const rankClients = (rows: TopClientRow[], order: TopClientsOrder, direction: SortDirection = "desc"): RankedClient[] => {
  const sign = direction === "desc" ? -1 : 1;
  return rows
    .map((row) => ({
      rank: 0,
      id: String(row.id_client ?? "sin-cliente"),
      clientKey: Number(row.id_client) || 0,
      client: row.client,
      document: row.document,
      shipments: toNumber(row.shipments),
      profitPr: toNumber(row.profit_pr),
      profit: toNumber(row.profit_op),
      lastShipment: row.last_shipment ?? "",
    }))
    .sort(
      (a, b) =>
        sign * compare(a, b, order) ||
        b.shipments - a.shipments ||
        b.profit - a.profit ||
        a.client.localeCompare(b.client, "es"),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));
};

export const totalsOf = (rows: RankedClient[]) =>
  rows.reduce(
    (total, row) => ({
      clients: total.clients + 1,
      shipments: total.shipments + row.shipments,
      profitPr: total.profitPr + row.profitPr,
      profit: total.profit + row.profit,
    }),
    { clients: 0, shipments: 0, profitPr: 0, profit: 0 },
  );

export const usd = (value: number): string =>
  `${value < 0 ? "-" : ""}US$ ${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const count = (value: number): string => value.toLocaleString("en-US");

// "Mostrando 1 – 50 de 3,842 clientes"
export const rangeText = (page: number, size: number, total: number): string =>
  total
    ? `Mostrando ${count((page - 1) * size + 1)} – ${count(Math.min(page * size, total))} de ${count(total)} clientes`
    : "Sin clientes para mostrar";

// "2025-12-03" → "Dic / 2025"
export const monthYear = (value: string | null): string => {
  const match = /^(\d{4})-(\d{2})/.exec(value ?? "");
  return match ? `${MONTHS[Number(match[2]) - 1]} / ${match[1]}` : "—";
};

// "2026-03-05" -> "05/03/2026"
export const displayDate = (value: string | null): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "Sin fecha";
};

// Columna "Cliente Varios": Grupal si el expediente tiene varios houses; sino Individual.
export const clienteVarios = (shipment: Pick<TopClientShipment, "houses_master">): "Grupal" | "Individual" =>
  Number(shipment.houses_master) > 1 ? "Grupal" : "Individual";

export const amount = (value: number | string | null | undefined): number => toNumber(value);

export const yearsParam = (years: number[]): string => [...years].sort((a, b) => a - b).join(",");
