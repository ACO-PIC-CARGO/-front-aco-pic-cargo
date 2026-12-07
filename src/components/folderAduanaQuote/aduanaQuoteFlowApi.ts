import type { MessageDirection } from "@/components/folderPricing/InternalCommunication/messageLabel";
import type { Id } from "@/types/aduanaQuote";
import { request } from "@/utils/request";

export interface AduanaQuoteMessage {
  id: Id;
  direction: MessageDirection;
  body: string;
  author_name: string | null;
  recipient_name: string | null;
  created_at: string;
  is_creation_note: boolean;
}

export interface SentAduanaQuoteMessage {
  id: Id;
  direction: MessageDirection;
  created_at: string;
}

export interface AduanaPricingRequestInfo {
  quote_code: string;
  pricing_name: string | null;
  pricing_notes: string | null;
  pending_since: string | null;
  can_request: boolean;
  blocked_reason: string | null;
  already_requested: boolean | null;
  client_name: string | null;
  transport_name: string | null;
  shipment_label: string | null;
}

export interface AduanaReturnStatus {
  id: number;
  name: string;
}

export interface AduanaReturnPayload {
  reason: string;
  status_id?: number;
}

/** What the notice popup shows; the socket event carries the same payload. */
export interface AduanaQuoteNotice {
  notification_id: Id;
  /** from_pricing: shared with everyone who can see Aduanas quotes, not sent to one person. */
  kind: "pricing_request" | "returned" | "from_pricing";
  branch_id: number;
  quote_id: Id;
  quote_code: string;
  client_name: string | null;
  created_by_name: string | null;
  pricing_notes: string | null;
  created_at: string;
  client_phone: string | null;
  transport_name: string | null;
  shipment_name: string | null;
  shipment_subtype: string | null;
  containers: { name: string; quantity: number }[];
  origin: string | null;
  destination: string | null;
  goods_value: number | null;
  weight: number | null;
  volume: number | null;
  priority_name: string | null;
  priority_color: string | null;
  return_reason: string | null;
  last_message_direction: MessageDirection | null;
}

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

export const listAduanaQuoteMessages = (quoteId: Id) =>
  request<AduanaQuoteMessage>({ method: "get", url: url(`aduana_quote_messages/${quoteId}`), headers: JSON_HEADERS });

export const sendAduanaQuoteMessage = (quoteId: Id, body: string) =>
  request<SentAduanaQuoteMessage>({ method: "post", url: url(`aduana_quote_messages/${quoteId}`), headers: JSON_HEADERS, data: { body } });

export const getAduanaPricingRequestInfo = (quoteId: Id) =>
  request<AduanaPricingRequestInfo>({ method: "get", url: url(`aduana_quote_pricing_request/${quoteId}`), headers: JSON_HEADERS });

export const requestAduanaPricing = (quoteId: Id, note: string | null) =>
  request({ method: "post", url: url(`aduana_quote_pricing_request/${quoteId}`), headers: JSON_HEADERS, data: note ? { note } : {} });

export const cancelAduanaPricingRequest = (quoteId: Id, reason: string) =>
  request({ method: "put", url: url(`aduana_quote_pricing_request/${quoteId}/cancel`), headers: JSON_HEADERS, data: { reason } });

export const listAduanaReturnStatuses = () =>
  request<AduanaReturnStatus>({ method: "get", url: url("aduana_quote_return_statuses"), headers: JSON_HEADERS });

export const returnAduanaQuoteToSales = (quoteId: Id, payload: AduanaReturnPayload) =>
  request({ method: "post", url: url(`aduana_quote_return_to_sales/${quoteId}`), headers: JSON_HEADERS, data: payload });

export const listPendingAduanaQuoteNotices = () =>
  request<AduanaQuoteNotice>({ method: "get", url: url("aduana_quote_notifications/pending"), headers: JSON_HEADERS });

export const markAduanaQuoteNoticeSeen = (noticeId: Id) =>
  request({ method: "put", url: url(`aduana_quote_notifications/${noticeId}/seen`), headers: JSON_HEADERS });

/** Opening the quote itself closes the notice shared with the team; the server ignores a quote without one. */
export const markAduanaQuoteNoticeSeenForQuote = (quoteId: Id) =>
  request({ method: "put", url: url(`aduana_quote_notifications/quote/${quoteId}/seen`), headers: JSON_HEADERS });

export const dismissAduanaQuoteNotice = (noticeId: Id) =>
  request({ method: "put", url: url(`aduana_quote_notifications/${noticeId}/dismiss`), headers: JSON_HEADERS });
