import { isPercentCharge } from "@/components/folderAduanaQuote/aduanaQuoteCharge";
import type { AduanaBlock, AduanaBlockLine } from "./quoteConsolidationApi";

type Format = (value: number) => string;

/** The Aduana block as the quote PDF prints it: every amount already formatted. */
export interface PdfAduanaBlock {
  code: string;
  sections: { name: string; total: string; lines: { name: string; detalle: string; valor: string }[] }[];
  totalServicios: string;
  taxes: { name: string; formula: string; valor: string }[];
  totalImpuestos: string;
  impuestosConceptos: string | null;
  total: string;
}

/** Pricing's own Aduana lines stop counting once the Aduanas quote of the pair is ready. */
export const withoutOwnAduana = <Cost extends { esaduanaflag?: unknown }>(costs: Cost[], block: AduanaBlock | null): Cost[] =>
  block ? costs.filter((cost) => Number(cost.esaduanaflag) !== 1) : costs;

export const blockTotal = (block: AduanaBlock | null): number => block?.total ?? 0;

export const blockLineDetail = (line: AduanaBlockLine, format: Format): string =>
  isPercentCharge(line) ? `${line.unit_sale}%` : `${line.quantity} × ${format(line.unit_sale)}`;

export const blockForPdf = (block: AduanaBlock | null, code: string, format: Format): PdfAduanaBlock | null =>
  block && {
    code,
    sections: block.sections.map((section) => ({
      name: section.name,
      total: format(section.total),
      lines: section.lines.map((line) => ({
        name: line.concept,
        detalle: blockLineDetail(line, format),
        valor: format(line.sale_total),
      })),
    })),
    totalServicios: format(block.sale),
    taxes: block.taxes.map((tax) => ({ name: tax.name, formula: tax.formula, valor: format(tax.amount) })),
    totalImpuestos: format(block.goods_taxes),
    impuestosConceptos: block.concept_taxes ? format(block.concept_taxes) : null,
    total: format(block.total),
  };

/** The block's concepts as income rows of the instructivo's summary; their taxes go in the tax rows. */
export const blockIncomeRows = (block: AduanaBlock | null) =>
  (block?.sections ?? []).flatMap((section) =>
    section.lines.map((line) => ({ concepto: line.concept, monto: line.sale_total, igv: 0, total: line.sale_total })),
  );

export const blockTaxRows = (block: AduanaBlock | null) => {
  if (!block) return [];
  const taxes = block.taxes.map((tax) => ({ descripcion: `${tax.name} (${tax.formula})`, monto: tax.amount }));
  if (block.concept_taxes) taxes.push({ descripcion: "Impuestos sobre servicios de aduana", monto: block.concept_taxes });
  return taxes.map((tax, index) => ({ ...tax, codigo: `aduana-${index}`, porcentaje: "—", base: false }));
};
