import { request } from "@/utils/request";

// Alertas importantes del house asociado a una cotización. El backend solo devuelve las que aplican, con lo que se
// llenó en el Pricing / instructivo (detalle): permisos especiales (datos de la carga por peso/volumen o instructivo),
// certificado de origen (Pricing paso 2 o instructivo) y carga peligrosa (step 1 de la cotización).

export type AlertCode = "PERMISOS_ESPECIALES" | "CERTIFICADO_ORIGEN" | "CARGA_PELIGROSA";

export interface AlertDetail {
  label: string;
  valor: string;
  archivo?: { ruta: string; name: string };
}

export interface HouseQuoteAlert {
  codigo: AlertCode;
  detalle?: AlertDetail[];
  verificado: boolean;
  verificado_por: string | null;
  verificado_at: string | null;
}

export interface MasterHouseAlerts {
  id_house: number;
  cliente: string;
  expediente: string | null;
  alertas: HouseQuoteAlert[];
}

export const ALERT_CODES: AlertCode[] = ["PERMISOS_ESPECIALES", "CERTIFICADO_ORIGEN", "CARGA_PELIGROSA"];

export const ALERT_INFO: Record<AlertCode, { title: string; text: string; icon: string; tone: string }> = {
  PERMISOS_ESPECIALES: {
    title: "Permisos especiales",
    text: "Verificar si la mercancía requiere permisos antes de continuar.",
    icon: "mdi-file-document-check-outline",
    tone: "permisos",
  },
  CERTIFICADO_ORIGEN: {
    title: "Certificado de origen",
    text: "Revisar si aplica para beneficios arancelarios o exoneración.",
    icon: "mdi-certificate-outline",
    tone: "certificado",
  },
  CARGA_PELIGROSA: {
    title: "Carga peligrosa",
    text: "Validar si la mercancía contiene materiales peligrosos o restringidos para el embarque.",
    icon: "mdi-fire-alert",
    tone: "peligrosa",
  },
};

const knownAlerts = (alertas: HouseQuoteAlert[] | undefined) =>
  (alertas ?? []).filter((alert) => ALERT_CODES.includes(alert.codigo));

export const hasPending = (alertas: HouseQuoteAlert[]) => alertas.some((alert) => !alert.verificado);

export async function fetchHouseAlerts(houseId: number): Promise<HouseQuoteAlert[]> {
  const response = await request<{ alertas: HouseQuoteAlert[] }>({ method: "get", url: `house_quote_alerts/${houseId}` });
  return response.estadoflag ? knownAlerts(response.data[0]?.alertas) : [];
}

export async function fetchMasterAlerts(masterId: number): Promise<MasterHouseAlerts[]> {
  const response = await request<{ houses: MasterHouseAlerts[] }>({ method: "get", url: `master_quote_alerts/${masterId}` });
  if (!response.estadoflag) return [];
  return (response.data[0]?.houses ?? []).map((house) => ({ ...house, alertas: knownAlerts(house.alertas) }));
}

// Devuelve las alertas actualizadas del house, o el mensaje de error.
export async function verifyHouseAlert(
  houseId: number,
  codigo: AlertCode,
): Promise<{ alertas: HouseQuoteAlert[] } | { error: string }> {
  const response = await request<{ alertas: HouseQuoteAlert[] }>({
    method: "put",
    url: `house_quote_alerts/${houseId}`,
    data: { codigo },
  });
  if (!response.estadoflag) return { error: response.mensaje || "No pudimos verificar la alerta. Intenta de nuevo." };
  return { alertas: knownAlerts(response.data[0]?.alertas) };
}
