import moment from "moment";
import type { AduanaQuoteView } from "@/types/aduanaQuote";

const REQUESTS_LAST_DAYS = 30;

/** The dates a list tab opens with: creation dates on every quote, request dates on Solicitadas por Ventas. */
export function initialListDates(view: AduanaQuoteView, today = moment()): { from: string | null; to: string | null } {
  if (view === "returned") return { from: null, to: null };
  const from = view === "pending_send" ? today.clone().subtract(REQUESTS_LAST_DAYS, "days") : today.clone().startOf("month");
  return { from: from.format("YYYY-MM-DD"), to: today.format("YYYY-MM-DD") };
}

const APPROVED_CODE = 4;
const QUOTING_CODE = 3;
const WAITING_CODE = 5;

/** Pricing's list colors: approved rows green, quoting red, waiting green text, the rest black. */
export function rowClassOf({ approved, status_code }: { approved: boolean; status_code: number | null }): string {
  if (approved || status_code === APPROVED_CODE) return "t-green-approved";
  if (status_code === QUOTING_CODE) return "t-red";
  if (status_code === WAITING_CODE) return "t-green";
  return "t-black";
}

const MODALITY_SHORT: Record<string, string> = { I: "Imp", E: "Exp" };

export const modalityShort = (code: string | null) => (code ? (MODALITY_SHORT[code] ?? code) : "");
