import type { Amount, Id, QuoteCargo, QuoteHeader, QuoteNotes, QuoteOption, QuoteSection } from "@/types/aduanaQuote";
import { isPercentCharge } from "./aduanaQuoteCharge";
import { incotermTitle } from "./aduanaQuoteFormat";
import { goodsComponents, lineTotals, optionSections, optionTotals, taxResults, type LineContext } from "./aduanaQuoteLines";
import { toNumber } from "./aduanaQuoteQuantity";

export interface PreviewCompany {
  name: string;
  logo: string | null;
  document: string;
  address: string;
  phone: string;
  /** Peru shows the SUNAT logo beside the customs taxes, as Pricing does. */
  peru: boolean;
}

/** The quote store's state the preview reads; its catalogs only need an id and a name. */
export interface PreviewSource {
  header: QuoteHeader;
  cargo: QuoteCargo;
  sections: QuoteSection[];
  options: QuoteOption[];
  notes: QuoteNotes;
  context: LineContext;
  fcl: boolean;
  saved: { number: number; created_on: string } | null;
  people: { id?: Id; nombrecompleto?: string }[];
  modalities: { id: Id; name: string }[];
  shipments: { id?: Id; embarque?: string }[];
  incoterms: { id?: Id; name?: string; description?: string }[];
  containerTypes: { id: Id; name: string }[];
  portsOrigin: { id_port?: Id; name?: string }[];
  portsDestination: { id_port?: Id; name?: string }[];
}

export interface PreviewLine {
  concept: string;
  quantity: number;
  unitSale: number;
  saleTotal: number;
  percent: boolean;
}

export interface PreviewOption {
  number: number;
  validUntil: string;
  transitDays: Amount;
  sections: { name: string; total: number; lines: PreviewLine[] }[];
  sale: number;
  taxes: { name: string; formula: string; amount: number }[];
  conceptTaxes: number;
  goodsTaxes: number;
  total: number;
}

export type QuotePreview = ReturnType<typeof quotePreview>;

/** Pricing's three ways of showing the services to the client, chosen each time the preview opens. */
export const REPORT_TYPES = [
  { value: "DETALLE", label: "Costo detallado por cada item", color: "red-darken-3" },
  { value: "TOTAL", label: "Totales por servicios", color: "indigo-darken-3" },
  { value: "AGRUPADO", label: "Reporte total general sin desglose", color: "orange-darken-3" },
] as const;
export type ReportType = (typeof REPORT_TYPES)[number]["value"];

/** A section with its concepts named (TOTAL) or a single concept; only DETALLE prices each concept, and a lone section leaves its price to the total. */
export interface ServiceRow {
  name: string;
  concepts: string | null;
  detail: PreviewLine | null;
  amount: number | null;
}

export function serviceRows(option: PreviewOption, type: ReportType): ServiceRow[] {
  if (type === "TOTAL") {
    return option.sections.map(({ name, total, lines }) => ({
      name,
      concepts: lines.map((line) => line.concept).join(", "),
      detail: null,
      amount: option.sections.length > 1 ? total : null,
    }));
  }
  const priced = type === "DETALLE";
  return option.sections
    .flatMap((section) => section.lines)
    .map((line) => ({ name: line.concept, concepts: null, detail: priced ? line : null, amount: priced ? line.saleTotal : null }));
}

const sameId = (a: unknown, b: Id | null) => b !== null && a !== undefined && a !== null && String(a) === String(b);
const find = <Row extends object>(rows: Row[], key: keyof Row, id: Id | null) => rows.find((row) => sameId(row[key], id));
const withoutBlanks = (texts: string[]) => texts.map((text) => text.trim()).filter(Boolean);

const previewOption = (option: QuoteOption, source: PreviewSource): PreviewOption => {
  const totals = optionTotals(option, source.context);
  return {
    number: option.number,
    validUntil: option.valid_until,
    transitDays: option.transit_days,
    sections: optionSections(option, source.sections, source.context).map((section) => ({
        name: section.section.name,
        total: section.sale,
        lines: section.lines.map((line) => {
          const { quantity, sale_total } = lineTotals(line, source.context);
          return { concept: line.concept, quantity, unitSale: toNumber(line.unit_sale), saleTotal: sale_total, percent: isPercentCharge(line) };
        }),
      })),
    sale: totals.sale,
    taxes: taxResults(option.goods_taxes, goodsComponents(source.cargo))
      .filter((result) => result.applied)
      .map(({ name, formula, amount }) => ({ name, formula, amount })),
    conceptTaxes: totals.conceptTaxes,
    goodsTaxes: totals.goodsTaxes,
    total: totals.total,
  };
};

/** What the client sees of the quote: sale amounts and customs taxes, never costs, providers or profit. */
export function quotePreview(
  source: PreviewSource,
  extra: { company: PreviewCompany; subtypes: { id: unknown; name: string }[]; today: string },
) {
  const { header, cargo } = source;
  return {
    company: extra.company,
    number: source.saved ? String(source.saved.number) : "Borrador",
    date: source.saved?.created_on ?? extra.today,
    client: header.client_name,
    clientPhone: header.client_phone,
    seller: find(source.people, "id", header.seller_id)?.nombrecompleto ?? "",
    modality: find(source.modalities, "id", header.modality_id)?.name ?? "",
    shipment: find(source.shipments, "id", header.shipment_id)?.embarque ?? "",
    subtype: find(extra.subtypes, "id", header.shipment_subtype_id)?.name ?? "",
    incoterm: incotermTitle(find(source.incoterms, "id", header.incoterm_id) ?? {}),
    origin: find(source.portsOrigin, "id_port", header.port_origin_id)?.name ?? "",
    destination: find(source.portsDestination, "id_port", header.port_destination_id)?.name ?? "",
    goodsDescription: header.goods_description.trim().toUpperCase(),
    containers: source.fcl
      ? cargo.containers
          .map(({ container_id, quantity }) => `${toNumber(quantity)} x ${find(source.containerTypes, "id", container_id)?.name ?? ""}`)
          .join(" + ")
      : null,
    packages: toNumber(cargo.packages),
    weightKg: toNumber(cargo.weight_kg),
    volumeM3: toNumber(cargo.volume_m3),
    fob: toNumber(cargo.fob),
    freight: toNumber(cargo.freight),
    insurance: toNumber(cargo.insurance),
    options: source.options.filter((option) => option.selected).map((option) => previewOption(option, source)),
    notes: { MAIN: withoutBlanks(source.notes.MAIN), INCLUDES: withoutBlanks(source.notes.INCLUDES), EXCLUDES: withoutBlanks(source.notes.EXCLUDES) },
  };
}
