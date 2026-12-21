export type Destino = "OPERATIVO" | "TRÁFICO";

export interface PricingInstructivoRow {
  id_house: number;
  id_quote: number;
  destino: Destino;
  fecha_instructivo: string;
  quote: string;
  expediente: string;
  house: string;
  cliente: string;
  vendedor: string;
  sentido: string;
  tipo: string;
  subtipo: string;
  ganancia: number | string;
  /** Máster del house y su sucursal; null mientras la carga siga en Tráfico. */
  id_master: number | null;
  master_branch: number | null;
  /** BL, ETD y check "Salida Confirmada" del máster. */
  nro_mbl: string | null;
  fecha_etd: string | null;
  salida_confirmada: boolean | null;
}

export interface DestinoGroup {
  destino: Destino;
  rows: PricingInstructivoRow[];
  ganancia: number;
}

// Primero todo lo que pasó a Operativo y luego todo lo de Tráfico.
export const DESTINOS: Destino[] = ["OPERATIVO", "TRÁFICO"];

export const amount = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

export const usd = (value: number): string =>
  `$ ${value.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const matchesSearch = (row: PricingInstructivoRow, search: string): boolean => {
  const words = normalize(search.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalize(
    [row.quote, row.expediente, row.house, row.nro_mbl, row.cliente, row.vendedor, row.sentido, row.tipo, row.subtipo].join(" "),
  );
  return words.every((word) => haystack.includes(word));
};

export const groupByDestino = (rows: PricingInstructivoRow[]): DestinoGroup[] =>
  DESTINOS.map((destino) => {
    const group = rows.filter((row) => row.destino === destino);
    return { destino, rows: group, ganancia: group.reduce((sum, row) => sum + amount(row.ganancia), 0) };
  });

// Salidas confirmadas en el máster; sin máster todavía cuenta como por confirmar.
export const salidasText = (rows: PricingInstructivoRow[]): string[] => {
  const confirmadas = rows.filter((row) => row.salida_confirmada).length;
  return [
    `Confirmadas de salida: ${confirmadas.toLocaleString("es-PE")}`,
    `Por confirmar salida: ${(rows.length - confirmadas).toLocaleString("es-PE")}`,
  ];
};

export const cargas = (count: number): string => `${count.toLocaleString("es-PE")} ${count === 1 ? "carga" : "cargas"}`;

// Filtros del panel derecho: base (fecha de instructivo) + los de Pricing + los de Máster.
export interface InstructivosFilter {
  desde: string | null;
  hasta: string | null;
  id_cliente: number | null;
  id_vendedor: number | null;
  id_pricing: number | null;
  id_marketing: number | null;
  id_status: number | null;
  id_modality: number | null;
  id_shipment: number | null;
  id_shipment_subtype: number | null;
  id_incoterm: number | null;
  id_temperatura: number | null;
  creacion_desde: string | null;
  creacion_hasta: string | null;
  envio_desde: string | null;
  envio_hasta: string | null;
  etd_desde: string | null;
  etd_hasta: string | null;
  eta_desde: string | null;
  eta_hasta: string | null;
  gestion: "SIN" | "CON" | null;
  id_gestion_user: number | null;
  status_op: "0" | "1" | null;
  status_adm: "0" | "1" | null;
}

export const emptyFilter = (desde: string | null, hasta: string | null): InstructivosFilter => ({
  desde,
  hasta,
  id_cliente: null,
  id_vendedor: null,
  id_pricing: null,
  id_marketing: null,
  id_status: null,
  id_modality: null,
  id_shipment: null,
  id_shipment_subtype: null,
  id_incoterm: null,
  id_temperatura: null,
  creacion_desde: null,
  creacion_hasta: null,
  envio_desde: null,
  envio_hasta: null,
  etd_desde: null,
  etd_hasta: null,
  eta_desde: null,
  eta_hasta: null,
  gestion: null,
  id_gestion_user: null,
  status_op: null,
  status_adm: null,
});

const RANGES: [keyof InstructivosFilter, keyof InstructivosFilter, string][] = [
  ["desde", "hasta", "fecha de instructivo"],
  ["creacion_desde", "creacion_hasta", "fecha de creación"],
  ["envio_desde", "envio_hasta", "fecha de envío al cliente"],
  ["etd_desde", "etd_hasta", "fecha ETD"],
  ["eta_desde", "eta_hasta", "fecha ETA"],
];

export const filterProblem = (filter: InstructivosFilter): string => {
  if (!filter.desde || !filter.hasta) return "Elige la fecha de instructivo desde y hasta.";
  for (const [from, to, label] of RANGES) {
    const start = filter[from];
    const end = filter[to];
    if (start && end && String(start) > String(end)) return `En la ${label}, "desde" no puede ser mayor que "hasta".`;
  }
  return "";
};

// Parámetros para el backend: solo los filtros con valor.
export const filterParams = (filter: InstructivosFilter): Record<string, string | number> =>
  Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== null && value !== "")) as Record<string, string | number>;

// Cuántos filtros (fuera de la fecha de instructivo) están activos, para el botón "Filtrar".
export const activeFilters = (filter: InstructivosFilter): number =>
  Object.entries(filter).filter(([key, value]) => key !== "desde" && key !== "hasta" && value !== null && value !== "").length;
