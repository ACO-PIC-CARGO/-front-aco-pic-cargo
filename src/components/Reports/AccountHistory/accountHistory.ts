// Estado de cuenta histórico (ADMINISTRACIÓN > REPORTES): Histórico Cliente | Histórico Proveedor.

export type HistoryKind = "client" | "provider";

export interface HistoryParty {
  id: number;
  name: string;
  document: string;
}

export interface HistoryApplication {
  code: string;
  amount: number;
}

// Pantalla donde se ve un movimiento: un cargo en Control de Gastos de su master o en la cuenta por cobrar / pagar
// administrativa; un abono o pago en Bancos (Ingresos / Egresos).
export interface HistoryLink {
  screen: "CONTROL" | "RECEIVABLE" | "PAYABLE" | "INCOME" | "EXPENSE";
  id: number;
  branch_id?: number;
}

export interface HistoryMovement {
  kind: "CHARGE" | "PAYMENT";
  link: HistoryLink | null;
  date: string | null;
  concept: string;
  detail: string | null;
  charge: number;
  payment: number;
  balance: number;
  applications: HistoryApplication[];
  arrived: boolean;
}

export interface HistoryDocument {
  code: string;
  link: HistoryLink | null;
  date: string | null;
  detail: string;
  amount: number;
  applied: number;
  pending: number;
  status: string;
  arrived: boolean;
}

// Totales de cada parte del reporte: embarques llegados / no llegados.
export interface HistorySectionTotals {
  arrived: boolean;
  opening: number;
  charged: number;
  paid: number;
  balance: number;
}

export interface HistorySection extends HistorySectionTotals {
  title: string;
  movements: HistoryMovement[];
  documents: HistoryDocument[];
}

export interface HistoryReport {
  company_name: string;
  company_document: string;
  company_logo: string | null;
  party_name: string;
  party_document: string;
  opening_balance: number;
  total_charged: number;
  total_paid: number;
  balance: number;
  movements: HistoryMovement[];
  documents: HistoryDocument[];
  sections: HistorySectionTotals[];
}

export interface HistoryPeriod {
  from: string | null;
  to: string | null;
}

export const HISTORY_SCREENS: Record<HistoryKind, string> = {
  client: "clientAccountHistory",
  provider: "providerAccountHistory",
};

export const HISTORY_LABELS = {
  client: {
    title: "Histórico Cliente",
    party: "Cliente",
    choose: "Elige el cliente",
    charged: "Total Facturado",
    paid: "Total Abonado",
    balance: "Saldo Pendiente",
    payment: "Abono",
  },
  provider: {
    title: "Histórico Proveedor",
    party: "Proveedor",
    choose: "Elige el proveedor",
    charged: "Total Compras",
    paid: "Total Pagado",
    balance: "Saldo por Pagar",
    payment: "Pago",
  },
} as const;

// "2026-12-01" -> "01/12/2026"
export const displayDate = (value: string | null | undefined): string => {
  const match = /^(\d{4,})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
};

export const money = (value: number | string | null | undefined): string =>
  Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const periodText = ({ from, to }: HistoryPeriod): string => {
  if (from && to) return `Periodo: ${displayDate(from)} al ${displayDate(to)}`;
  if (from) return `Periodo: desde el ${displayDate(from)}`;
  if (to) return `Periodo: hasta el ${displayDate(to)}`;
  return "Periodo: todo el historial";
};

export const documentTotals = (documents: HistoryDocument[]) =>
  documents.reduce(
    (sum, doc) => ({
      amount: sum.amount + Number(doc.amount),
      applied: sum.applied + Number(doc.applied),
      pending: sum.pending + Number(doc.pending),
    }),
    { amount: 0, applied: 0, pending: 0 },
  );

// "2022MBL00601 - Factura: F005-1, F005-2 · Proforma: 41209" -> una línea por master y por tipo de documento.
export const docLines = (code: string): string[] => {
  const cut = code.indexOf(" - ");
  return cut < 0 ? [code] : [code.slice(0, cut), ...code.slice(cut + 3).split(" · ")];
};

// Desglose de una tarjeta de totales: cuánto es de embarques llegados y cuánto de no llegados.
export const totalsSplit = (report: HistoryReport, field: "charged" | "paid" | "balance") => {
  const of = (arrived: boolean) => Number(report.sections?.find((section) => section.arrived === arrived)?.[field] ?? 0);
  return { arrived: of(true), notArrived: of(false) };
};

// Parte el reporte en "Embarques llegados" y "Embarques no llegados"; una parte sin filas no se muestra.
export const historySections = (report: HistoryReport): HistorySection[] =>
  (report.sections ?? [])
    .map((totals) => ({
      ...totals,
      title: totals.arrived ? "Embarques llegados" : "Embarques no llegados",
      movements: report.movements.filter((movement) => movement.arrived === totals.arrived),
      documents: report.documents.filter((doc) => doc.arrived === totals.arrived),
    }))
    .filter((section) => section.movements.length || section.documents.length);

export const historyQuery = (partyId: number, period: HistoryPeriod) => ({
  entitie_id: partyId,
  ...(period.from ? { from: period.from } : {}),
  ...(period.to ? { to: period.to } : {}),
});

// Ruta (y pantalla del menú que da el acceso) de cada destino del ojo.
export const LINK_TARGETS = {
  CONTROL: { menu: "listControlGastos", tooltip: "Ver en Control de Gastos" },
  RECEIVABLE: { menu: "moduleAccountReceivable", tooltip: "Ver la cuenta por cobrar" },
  PAYABLE: { menu: "controlAccountPays", tooltip: "Ver la cuenta por pagar" },
  INCOME: { menu: "listBankCxC", tooltip: "Ver el abono en Bancos" },
  EXPENSE: { menu: "listBankCxP", tooltip: "Ver el pago en Bancos" },
} as const;

export const linkRoute = (link: HistoryLink) => {
  if (link.screen === "CONTROL") return { name: "verControlGasto", params: { id: link.id, id_branch: link.branch_id ?? "" } };
  if (link.screen === "RECEIVABLE") return { name: "viewAccountPaysCxC", params: { id: link.id } };
  if (link.screen === "INCOME") return { name: "verPagosPorCliente", params: { id: link.id } };
  if (link.screen === "EXPENSE") return { name: "verPagosPorProveedor", params: { id: link.id } };
  return { name: "viewAccountPays", params: { id: link.id } };
};

// Filas por página de las tablas en pantalla (el PDF y el Excel salen completos).
export const ALL_ROWS = -1;
export const PAGE_SIZES = [
  { title: "5", value: 5 },
  { title: "10", value: 10 },
  { title: "20", value: 20 },
  { title: "50", value: 50 },
  { title: "100", value: 100 },
  { title: "Todo", value: ALL_ROWS },
];
export const DEFAULT_PAGE_SIZE = 10;

export const pageOf = <Row>(rows: Row[], page: number, size: number): Row[] =>
  size === ALL_ROWS ? rows : rows.slice((page - 1) * size, page * size);

export const pageCount = (total: number, size: number): number =>
  size === ALL_ROWS ? 1 : Math.max(1, Math.ceil(total / size));
