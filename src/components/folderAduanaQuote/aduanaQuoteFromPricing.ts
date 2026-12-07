import moment from "moment";
import { ref } from "vue";
import { goodsTaxesFor } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import type { AduanaQuoteSetup, Amount, CostCandidate, Id, QuoteCargo, QuoteHeader } from "@/types/aduanaQuote";
import type { EstadoCotizacion, Servicio } from "@/types/cotizacion";
import { hasFailed, request, rowsOf } from "@/utils/request";
import { firstOption, servicesFromCandidates } from "./aduanaQuoteLines";
import { defaultNotes } from "./aduanaQuoteNotes";
import { quotePayload } from "./aduanaQuotePayload";
import { containerIds } from "./aduanaQuoteRules";

/** What a Pricing quote gives to its Aduanas quote; containers only come on a container shipment. */
export interface PricingSeed {
  client_id: number;
  modality_id: number;
  shipment_id: number;
  shipment_subtype_id: number | null;
  incoterm_id: number | null;
  port_origin_id: number | null;
  port_destination_id: number | null;
  packages: number | null;
  weight_kg: Amount;
  volume_m3: Amount;
  containers: { container_id: number; quantity: number }[];
  fob: Amount;
  insurance: Amount;
  goods_description: string | null;
  dangerous_goods: boolean | null;
  supplier_name: string | null;
  supplier_phone: string | null;
  supplier_address: string | null;
  marketing_id: number | null;
  seller_id: number | null;
  pricing_user_id: number | null;
  priority_id: Id | null;
}

interface SeedQuote {
  seed: PricingSeed;
  /** The sale freight of Pricing's option 1; 0 when that option has none yet. */
  freight: number;
  setup: AduanaQuoteSetup;
  candidates: CostCandidate[];
  statuses: EstadoCotizacion[];
  today: string;
}

export type FromPricingOutcome = "created" | "skipped" | "failed";

const JSON_HEADERS = { "Content-Type": "application/json" };
const ADUANA_IN_DESTINATION = 6;
const FAILED = "La cotización se guardó, pero no pudimos crear la de aduana. Vuelve a guardarla para intentarlo de nuevo.";
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

/** Only "ADUANA EN DESTINO" asks for an Aduanas quote; Pricing keeps a checked service as true or 1. */
export const wantsAduanaQuote = (services: Servicio[]) =>
  services.some((service) => Number(service.code_service) === ADUANA_IN_DESTINATION && Number(service.status) === 1);

/** The last result worth telling the Pricing user; the notice popup shows it. */
export const aduanaFromPricingResult = ref<{ message: string; failed: boolean } | null>(null);

/** The body of POST /aduana_quote_from_pricing: the quote a person would get by typing the Pricing data in Aduanas. */
export const payloadFromPricingSeed = ({ seed, freight, setup, candidates, statuses, today }: SeedQuote) => {
  const header: QuoteHeader = {
    status_id: statuses.find((item) => Number(item.defaultstatus) === 1)?.id ?? null,
    regime_id: setup.regimes.find((item) => item.is_default)?.id ?? null,
    priority_id: seed.priority_id,
    marketing_id: seed.marketing_id,
    client_id: seed.client_id,
    client_name: "",
    client_phone: "",
    seller_id: seed.seller_id,
    pricing_user_id: seed.pricing_user_id,
    modality_id: seed.modality_id,
    shipment_id: seed.shipment_id,
    shipment_subtype_id: seed.shipment_subtype_id,
    incoterm_id: seed.incoterm_id,
    port_origin_id: seed.port_origin_id,
    port_destination_id: seed.port_destination_id,
    dangerous_goods: seed.dangerous_goods,
    goods_description: seed.goods_description ?? "",
    supplier_name: seed.supplier_name ?? "",
    supplier_phone: seed.supplier_phone ?? "",
    supplier_address: seed.supplier_address ?? "",
  };
  const cargo: QuoteCargo = {
    containers: seed.containers,
    packages: seed.packages,
    weight_kg: seed.weight_kg,
    volume_m3: seed.volume_m3,
    fob: seed.fob,
    freight: freight > 0 ? freight : null,
    insurance: seed.insurance,
  };
  const services = servicesFromCandidates(candidates, [], []);
  const options = [firstOption(candidates, services, goodsTaxesFor(setup.taxes, seed.modality_id), today)];
  return quotePayload(
    { header, cargo, services, options, notes: defaultNotes(services, setup.notes, options), pricing_notes: "" },
    { cargo, multipliers: setup.multipliers, shipmentId: seed.shipment_id },
    { isComplete: true, isFcl: seed.containers.length > 0 },
  );
};

const report = (outcome: FromPricingOutcome, message = FAILED) => {
  if (outcome !== "skipped") aduanaFromPricingResult.value = { message, failed: outcome === "failed" };
  return outcome;
};

/** The route's catalog costs, as the Aduanas form loads them: none until the quote has an incoterm. */
const routeCosts = (seed: PricingSeed) =>
  seed.incoterm_id === null
    ? null
    : request<CostCandidate>({
        method: "get",
        url: url("aduana_quote_costs"),
        headers: JSON_HEADERS,
        params: {
          modality_id: seed.modality_id,
          shipment_id: seed.shipment_id,
          incoterm_id: seed.incoterm_id,
          container_ids: containerIds(seed).join(",") || undefined,
        },
      });

async function createFromSeed(pricingQuoteId: Id, freight: number): Promise<FromPricingOutcome> {
  const seedAnswer = await request<PricingSeed>({ method: "get", url: url(`aduana_quote_pricing_seed/${pricingQuoteId}`), headers: JSON_HEADERS });
  const [seed] = rowsOf(seedAnswer);
  if (!seed) return report(hasFailed(seedAnswer) ? "failed" : "skipped");

  const [setupAnswer, statusAnswer, costsAnswer] = await Promise.all([
    request<AduanaQuoteSetup>({ method: "get", url: url("aduana_quote_setup"), headers: JSON_HEADERS }),
    request<EstadoCotizacion>({ method: "post", url: url("getQuoteStatus"), headers: JSON_HEADERS, data: {} }),
    routeCosts(seed),
  ]);
  const [setup] = rowsOf(setupAnswer);
  if (!setup || hasFailed(statusAnswer) || (costsAnswer && hasFailed(costsAnswer))) return report("failed");

  const answer = await request({
    method: "post",
    url: url(`aduana_quote_from_pricing/${pricingQuoteId}`),
    headers: JSON_HEADERS,
    data: payloadFromPricingSeed({
      seed,
      freight,
      setup,
      candidates: costsAnswer ? rowsOf(costsAnswer) : [],
      statuses: rowsOf(statusAnswer),
      today: moment().format("YYYY-MM-DD"),
    }),
  });
  if (answer.estadoflag) return report("created", answer.mensaje);
  return report(hasFailed(answer) ? "failed" : "skipped");
}

/**
 * After a Pricing save: creates the Aduanas quote of a Pricing quote that carries "ADUANA EN DESTINO" and has none yet.
 * It never rejects, so the Pricing save that awaits it always answers.
 */
export const createAduanaQuoteFromPricing = (pricingQuoteId: Id, freight: number): Promise<FromPricingOutcome> =>
  createFromSeed(pricingQuoteId, freight).catch(() => report("failed"));
