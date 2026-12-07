import Swal from "sweetalert2";
import type { QuoteNotice } from "@/components/folderPricing/QuoteNotifications/quoteNotificationApi";
import type { Id } from "@/types/aduanaQuote";
import { needsStatusChoice } from "@/components/folderPricing/QuoteReturn/needsStatusChoice";
import { requestAduanaPricing, type AduanaQuoteNotice, type AduanaReturnPayload, type AduanaReturnStatus } from "./aduanaQuoteFlowApi";

export type SaveChoice = "save_only" | "save_and_request";

export interface RequestOutcome {
  estadoflag: boolean;
  mensaje: string;
}

const REQUEST_SENT = "Enviamos la solicitud a pricing.";
const REQUEST_FAILED =
  "Guardamos la cotización, pero no pudimos enviar la solicitud a pricing. Revisa tu conexión y solicítala desde el botón Solicitar a pricing.";

/** Asks Pricing for a quote just saved, when the person chose to; null when nothing was asked. */
export async function requestPricingAfterSave(
  choice: SaveChoice,
  { saved, quoteId }: { saved: boolean; quoteId: Id | null | undefined },
): Promise<RequestOutcome | null> {
  if (choice !== "save_and_request" || !saved || quoteId === null || quoteId === undefined) return null;
  const answer = await requestAduanaPricing(quoteId, null);
  if (answer.estadoflag) return { estadoflag: true, mensaje: answer.mensaje || REQUEST_SENT };
  return { estadoflag: false, mensaje: answer.tipomensaje === "TMSGERR" || !answer.mensaje ? REQUEST_FAILED : answer.mensaje };
}

export function showRequestOutcome(outcome: RequestOutcome) {
  void Swal.fire({
    icon: outcome.estadoflag ? "success" : "warning",
    title: outcome.estadoflag ? "Solicitud enviada" : "No se envió la solicitud a pricing",
    text: outcome.mensaje,
  });
}

export const returnReady = (statuses: AduanaReturnStatus[], statusId: number | null, reason: string): boolean =>
  statuses.length > 0 && reason.trim() !== "" && (!needsStatusChoice(statuses) || statusId !== null);

/** With a single return status the server applies it, so only a chosen one travels. */
export const returnPayload = (statuses: AduanaReturnStatus[], statusId: number | null, reason: string): AduanaReturnPayload => ({
  reason: reason.trim(),
  ...(needsStatusChoice(statuses) && statusId !== null ? { status_id: statusId } : {}),
});

/**
 * Pricing's notice cards read the shipment from its name and LCL flags; Aduanas sends a subtype instead. A quote that
 * came from Pricing uses the request card.
 */
export const noticeAsQuoteNotice = (notice: AduanaQuoteNotice): QuoteNotice => ({
  ...notice,
  kind: notice.kind === "returned" ? "returned" : "pricing_request",
  quote_id: Number(notice.quote_id),
  shipment_name: [notice.shipment_name, notice.shipment_subtype].filter(Boolean).join(" ") || null,
  individual_flag: false,
  group_flag: false,
});
