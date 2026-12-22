import { request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";

// PRICING > COTIZACIÓN > COMUNICACIÓN CON PROVEEDORES: llamadas y mensajes con los proveedores.
// (Pricing es la comunicación con el cliente; esta, con el proveedor. Más adelante se podrá asociar a una cotización.)
export const PANTALLA = "comunicacionProveedor";

export type Medio = "LLAMADA" | "WHATSAPP" | "CORREO" | "REUNION" | "OTRO";
export const MEDIOS: { value: Medio; title: string; icono: string; color: string }[] = [
  { value: "LLAMADA", title: "Llamada", icono: "mdi-phone-outline", color: "blue-darken-2" },
  { value: "WHATSAPP", title: "WhatsApp", icono: "mdi-whatsapp", color: "green-darken-2" },
  { value: "CORREO", title: "Correo", icono: "mdi-email-outline", color: "deep-purple-darken-1" },
  { value: "REUNION", title: "Reunión", icono: "mdi-account-group-outline", color: "orange-darken-3" },
  { value: "OTRO", title: "Otro", icono: "mdi-message-text-outline", color: "blue-grey-darken-1" },
];
export const medioDe = (valor: string | null | undefined) => MEDIOS.find((m) => m.value === valor) ?? MEDIOS[4]!;

export interface ContactoProveedor { nombre: string; cargo: string | null; telefono: string | null }
export interface ProveedorBuscado {
  id: number;
  correlativo: string | null;
  nombrecompleto: string;
  documento: string | null;
  tipo_proveedor: string | null;
  pais: string | null;
  telefono: string | null;
  contactos: ContactoProveedor[];
  total?: number | string;
}

export interface Comunicacion {
  id: number;
  codigo: string;
  id_proveedor: number;
  proveedor: string;
  correlativo_proveedor: string | null;
  tipo_proveedor: string | null;
  medio: Medio;
  fecha: string; // "YYYY-MM-DD HH:mm"
  contacto: string | null;
  telefono: string | null;
  comentario: string;
  registrado_por: string | null;
  total?: number | string;
}

export interface FormComunicacion {
  id: number | null;
  proveedor: ProveedorBuscado | null;
  medio: Medio | null;
  fecha: string | null; // YYYY-MM-DD
  hora: string; // HH:mm
  contacto: string;
  telefono: string;
  comentario: string;
}

export interface FiltroComunicacion {
  // proveedor elegido en el buscador de la barra (autocompletado)
  id_proveedor: number | null;
  busqueda: string;
  medio: Medio | null;
  desde: string | null;
  hasta: string | null;
}

export const buscarProveedores = (params: { search?: string; page: number; limit: number; id?: number }) =>
  request<ProveedorBuscado>({ method: "get", url: "comunicacion_proveedor/proveedores", params });

export const listarComunicaciones = (filtro: FiltroComunicacion, pagina: number, limite: number) =>
  request<Comunicacion>({
    method: "get",
    url: "comunicacion_proveedor",
    params: {
      busqueda: filtro.busqueda.trim() || undefined,
      id_proveedor: filtro.id_proveedor || undefined,
      medio: filtro.medio || undefined,
      desde: filtro.desde || undefined,
      hasta: filtro.hasta || undefined,
      pagina,
      limite,
    },
  });

export function guardarComunicacion(form: FormComunicacion): Promise<ApiResponse<{ id: number; codigo: string }[]>> {
  const data = {
    id_proveedor: form.proveedor?.id,
    medio: form.medio,
    fecha: `${form.fecha} ${form.hora}`,
    contacto: form.contacto.trim(),
    telefono: form.telefono.trim(),
    comentario: form.comentario.trim(),
  };
  return form.id
    ? request({ method: "put", url: `comunicacion_proveedor/${form.id}`, data })
    : request({ method: "post", url: "comunicacion_proveedor", data });
}

export const eliminarComunicacion = (id: number) => request({ method: "delete", url: `comunicacion_proveedor/${id}` });
