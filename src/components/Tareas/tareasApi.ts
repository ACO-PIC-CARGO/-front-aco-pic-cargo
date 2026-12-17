import axios from "@/api/http";
import { request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";

// Solicitudes de tareas entre usuarios (sobre de la cabecera)
export const TAREA_AVISO_EVENT = "aviso-tarea";

export type EstadoTarea = "PENDIENTE" | "EN_PROCESO" | "FINALIZADO" | "RECHAZADO" | "ANULADO";
export type Prioridad = "BAJA" | "MEDIA" | "ALTA";
export type Bandeja = "RECIBIDAS" | "ENVIADAS";
/** carpetas del historial; SUCURSAL solo para el Usuario Master (perfil 01) */
export type Carpeta = Bandeja | "TODAS" | "SUCURSAL";

/** socket de avisos que comparte la cabecera (DashboardMain) con las pantallas */
export const SOCKET_AVISOS = "socketAvisos";
export interface AvisoSource {
  on(event: string, listener: (aviso: AvisoTarea) => void): unknown;
  off(event: string, listener: (aviso: AvisoTarea) => void): unknown;
}

export interface Tarea {
  id: number;
  codigo: string;
  branch_id: number;
  titulo: string;
  prioridad: Prioridad;
  fecha_limite: string | null;
  estado: EstadoTarea;
  avance: number | null;
  id_user_crea: number;
  creador: string;
  destinatarios: { id_user: number; nombre: string }[];
  created_at: string;
  updated_at: string;
  ultimo_comentario: string | null;
  ultimo_usuario: string | null;
  sin_leer: boolean;
  soy_creador: boolean;
  soy_destinatario: boolean;
}

export interface Adjunto { ruta: string; nombre: string }

export interface PasoTarea {
  id: number;
  estado_anterior: EstadoTarea | null;
  estado_nuevo: EstadoTarea;
  avance: number | null;
  comentario: string | null;
  usuario: string;
  created_at: string;
  adjunto: Adjunto | null;
}

export interface DetalleTarea {
  tarea: Tarea;
  descripcion: string;
  adjunto: Adjunto | null;
  historial: PasoTarea[];
}

export interface UsuarioTarea {
  id_user: number;
  usuario: string;
  nombre: string;
  email: string | null;
  roles: { id_position: number; nombre: string }[];
}

/** Aviso por socket: la solicitud tal como quedó + qué pasó */
export interface AvisoTarea extends Partial<Tarea> {
  accion: "CREADA" | "ESTADO";
}

export interface NuevaTarea {
  titulo: string;
  descripcion: string;
  destinos: number[];
  prioridad: Prioridad;
  fecha_limite: string | null;
  id_path: number | null;
}

export interface CambioEstado {
  estado: Exclude<EstadoTarea, "PENDIENTE">;
  comentario: string;
  avance: number | null;
  id_path: number | null;
}

const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

export const ESTADOS: Record<EstadoTarea, { titulo: string; color: string; icono: string }> = {
  PENDIENTE: { titulo: "Pendiente", color: "orange-darken-2", icono: "mdi-clock-outline" },
  EN_PROCESO: { titulo: "En proceso", color: "blue-darken-1", icono: "mdi-progress-wrench" },
  FINALIZADO: { titulo: "Finalizado", color: "green-darken-1", icono: "mdi-check-circle-outline" },
  RECHAZADO: { titulo: "Rechazado", color: "red-darken-1", icono: "mdi-close-circle-outline" },
  ANULADO: { titulo: "Anulado", color: "grey-darken-1", icono: "mdi-cancel" },
};

export const PRIORIDADES: Record<Prioridad, { titulo: string; color: string }> = {
  BAJA: { titulo: "Baja", color: "grey" },
  MEDIA: { titulo: "Media", color: "amber-darken-2" },
  ALTA: { titulo: "Alta", color: "red-darken-1" },
};

export const estadoSesion = () =>
  request<{ puede_enviar: boolean; sin_leer: number; recibidas_abiertas: number; enviadas_abiertas: number; es_master: boolean }>({ method: "get", url: url("tareas/estado") });

export const listarUsuarios = () => request<UsuarioTarea>({ method: "get", url: url("tareas/usuarios") });

export const listarTareas = (bandeja: Bandeja, abiertas: boolean) =>
  request<{ tarea: Tarea }>({ method: "get", url: url("tareas"), params: { bandeja, abiertas: abiertas ? 1 : 0 } });

export interface FiltrosHistorial {
  carpeta: Carpeta;
  estado: EstadoTarea | null;
  prioridad: Prioridad | null;
  desde: string | null;
  hasta: string | null;
  q: string;
  pagina: number;
  por_pagina: number;
}

export const buscarHistorial = (f: FiltrosHistorial) =>
  request<{ tarea: Tarea; total: number }>({
    method: "get",
    url: url("tareas/historial"),
    params: {
      bandeja: f.carpeta,
      estado: f.estado ?? undefined,
      prioridad: f.prioridad ?? undefined,
      desde: f.desde ?? undefined,
      hasta: f.hasta ?? undefined,
      q: f.q.trim() || undefined,
      pagina: f.pagina,
      por_pagina: f.por_pagina,
    },
  });

export const conteosHistorial = () =>
  request<{ bandeja: "RECIBIDAS" | "ENVIADAS" | "SUCURSAL"; estado: EstadoTarea; cantidad: number; sin_leer: number }>({
    method: "get",
    url: url("tareas/conteos"),
  });

export const abrirTarea = (id: number) => request<DetalleTarea>({ method: "get", url: url(`tareas/${id}`) });

export const crearTarea = (datos: NuevaTarea) => request<Tarea>({ method: "post", url: url("tareas"), data: datos });

export const cambiarEstado = (id: number, datos: CambioEstado) =>
  request<Tarea>({ method: "put", url: url(`tareas/${id}/estado`), data: datos });

const ADJUNTO_FALLIDO = "No pudimos subir el archivo adjunto. Intenta de nuevo.";

/** Sube un adjunto y devuelve su id (table_allpath) */
export async function subirAdjunto(archivo: File): Promise<{ id: number | null; mensaje: string | null }> {
  const data = new FormData();
  data.append("file", archivo);
  try {
    const { data: r } = await axios.post<ApiResponse<{ insertid: number }[]>>(url("uploadAllPath"), data);
    const id = r.estadoflag ? r.data?.[0]?.insertid ?? null : null;
    return { id, mensaje: id ? null : r.mensaje || ADJUNTO_FALLIDO };
  } catch (error) {
    const mensaje = (error as { response?: { data?: { mensaje?: string } } }).response?.data?.mensaje;
    return { id: null, mensaje: mensaje || ADJUNTO_FALLIDO };
  }
}

/** "hace 5 min", "ayer 14:30", "12/12/2026 09:10" */
export function cuando(fecha: string): string {
  const d = new Date(fecha);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const hora = d.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
  const hoy = new Date();
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (d.toDateString() === hoy.toDateString()) return `hoy ${hora}`;
  if (d.toDateString() === ayer.toDateString()) return `ayer ${hora}`;
  return `${d.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" })} ${hora}`;
}
