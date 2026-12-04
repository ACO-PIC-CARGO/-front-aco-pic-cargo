import moment from "moment";
import type { AduanaQuoteView } from "@/types/aduanaQuote";

const REQUESTS_LAST_DAYS = 30;

/** The dates a list tab opens with: creation dates on every quote, request dates on Solicitadas por Ventas. */
export function initialListDates(view: AduanaQuoteView, today = moment()): { from: string | null; to: string | null } {
  if (view === "returned") return { from: null, to: null };
  const from = view === "pending_send" ? today.clone().subtract(REQUESTS_LAST_DAYS, "days") : today.clone().startOf("month");
  return { from: from.format("YYYY-MM-DD"), to: today.format("YYYY-MM-DD") };
}
