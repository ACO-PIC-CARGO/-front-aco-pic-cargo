import axios from "@/api/http";
import type { AduanaInstructivoData, Id } from "@/types/aduanaQuote";
import type { RespuestaArchivo } from "@/types/cotizacion";
import { request } from "@/utils/request";
import type { instructivoPrintPayload } from "./aduanaQuoteApproval";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

export interface AduanaApproval {
  nuevoexpediente: boolean;
  id_exp: number | string | null;
  fecha_validez: string | null;
  id_house: number | string;
  id_opcion: number | string | null;
  id_opcion_house: number | string | null;
}

export interface AduanaApproved {
  code_master: string | null;
  nro_master: number | null;
  id_master: number | null;
  id_house: number;
}

export const getAduanaInstructivoData = (quoteId: Id) =>
  request<AduanaInstructivoData>({ method: "get", url: url(`aduana_quote_instructivo_data/${quoteId}`), headers: JSON_HEADERS });

export const approveAduanaQuote = (quoteId: Id, approval: AduanaApproval, idempotencyKey: string) =>
  request<AduanaApproved>({
    method: "put",
    url: url(`aduana_quote_approve/${quoteId}`),
    headers: { ...JSON_HEADERS, "idempotency-key": idempotencyKey },
    data: approval,
  });

/** The PDF route answers with a file path, not with the usual rows. */
export const printAduanaInstructivo = async (quoteId: Id, payload: ReturnType<typeof instructivoPrintPayload>) =>
  (await axios.post<RespuestaArchivo>(url(`aduana_quote_instructivo_print/${quoteId}`), payload, { headers: JSON_HEADERS })).data;
