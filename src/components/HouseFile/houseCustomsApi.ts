import { request } from "@/utils/request";
import { withAuthorization } from "@/utils/adminCredentials";
import type { AdminCredentials } from "@/types/seguridad";
import type { ApiResponse } from "@/types/api";

// House > tab "Documentos de Aduana"

export interface CustomsDocumentFile {
  id: number;
  url: string;
  name: string;
  uploaded_at: string;
  uploaded_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  unapproved_at: string | null;
  unapproved_admin: string | null;
}

export interface CustomsDocument {
  id: number;
  name: string;
  comment: string;
  is_default: boolean;
  file_id: number | null;
  file_url: string | null;
  file_name: string | null;
  uploaded_at: string | null;
  uploaded_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  history: CustomsDocumentFile[];
}

export interface CustomsEmailTemplate {
  id: number | null;
  name: string;
  to_emails: string;
  cc_emails: string;
  subject: string;
  body: string;
}

export interface CustomsEmail {
  to: string;
  cc: string;
  subject: string;
  message: string;
  document_ids: number[];
}

/** Datos del house que se reemplazan en el asunto y el mensaje de la plantilla. */
export interface CustomsPlaceholders {
  nro_hbl?: string | null;
  expediente?: string | null;
  cliente?: string | null;
}

export const PLACEHOLDERS: { key: keyof CustomsPlaceholders; label: string }[] = [
  { key: "nro_hbl", label: "N° BL House" },
  { key: "expediente", label: "Expediente" },
  { key: "cliente", label: "Cliente" },
];

export const fillPlaceholders = (text: string, data: CustomsPlaceholders): string =>
  text.replace(/\{(nro_hbl|expediente|cliente)\}/g, (_match, key: keyof CustomsPlaceholders) => String(data[key] ?? "").trim());

const base = (houseId: number) => `house_customs_documents/${houseId}`;
const doc = (houseId: number, documentId: number) => `${base(houseId)}/documents/${documentId}`;

export const listDocuments = (houseId: number) =>
  request<CustomsDocument>({ method: "get", url: base(houseId) });

export const createDocument = (houseId: number, name: string) =>
  request({ method: "post", url: `${base(houseId)}/documents`, data: { name } });

export const deleteDocument = (houseId: number, documentId: number) =>
  request({ method: "delete", url: doc(houseId, documentId) });

export const saveComment = (houseId: number, documentId: number, comment: string) =>
  request({ method: "put", url: `${doc(houseId, documentId)}/comment`, data: { comment } });

export const approveDocument = (houseId: number, documentId: number) =>
  request({ method: "put", url: `${doc(houseId, documentId)}/approval` });

export const unapproveDocument = (houseId: number, documentId: number, admin: AdminCredentials) =>
  request({ method: "delete", url: `${doc(houseId, documentId)}/approval`, data: withAuthorization(admin) });

/** Sube el archivo (uploadAllPath) y lo deja como el vigente del documento. */
export async function uploadDocumentFile(houseId: number, documentId: number, file: File): Promise<ApiResponse> {
  const form = new FormData();
  form.append("file", file);
  const uploaded = await request<{ insertid: number }>({ method: "post", url: "uploadAllPath", data: form });
  const pathId = uploaded.data?.[0]?.insertid;
  if (!uploaded.estadoflag || !pathId) {
    return { ...uploaded, estadoflag: false, mensaje: uploaded.mensaje || "No pudimos subir el archivo. Intenta de nuevo." };
  }
  return request({ method: "post", url: `${doc(houseId, documentId)}/files`, data: { path_id: pathId } });
}

export const listTemplates = () =>
  request<CustomsEmailTemplate>({ method: "get", url: "house_customs_email_templates" });

export const saveTemplate = (template: CustomsEmailTemplate) =>
  request<{ id: number }>({
    method: template.id ? "put" : "post",
    url: template.id ? `house_customs_email_templates/${template.id}` : "house_customs_email_templates",
    data: template,
  });

export const deleteTemplate = (id: number) =>
  request({ method: "delete", url: `house_customs_email_templates/${id}` });

export const sendEmail = (houseId: number, email: CustomsEmail) =>
  request({ method: "post", url: `${base(houseId)}/email`, data: email });
