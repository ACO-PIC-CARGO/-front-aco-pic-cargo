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

export const blockTotal = (block: AduanaBlock | null): number => block?.total ?? 0;

/** Pricing's services and the Aduanas ones, each with its tax; the goods taxes stay out. */
export const freightAndAduanaTotal = (block: AduanaBlock | null, pricingServices: number, pricingTax: number): number | null =>
  block && pricingServices + pricingTax + block.sale + block.concept_taxes;

/** While unified, costs of unchecked services don't count; matched by service code, since groups can differ. */
export const countedCosts = <Cost extends { code_service?: unknown }>(
  costs: Cost[],
  services: { code_service?: unknown; status?: unknown }[],
  unified: boolean,
): Cost[] => {
  if (!unified) return costs;
  const unchecked = new Set(services.filter((service) => Number(service.status) !== 1).map((service) => String(service.code_service)));
  return costs.filter((cost) => cost.code_service == null || !unchecked.has(String(cost.code_service)));
};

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
