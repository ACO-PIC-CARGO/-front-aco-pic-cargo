import { shallowReactive } from "vue";
import { request } from "@/utils/request";

// Al elegir en un formulario un cliente sin persona de contacto o teléfono, o un proveedor sin tipo, sale el aviso para
// completarlo. El aviso es único y vive en App.vue
// (DatosContactoDialog). Los filtros y las pantallas de solo lectura no lo piden.

export type TipoEntidad = "cliente" | "proveedor";

export interface DatosContacto {
  id: number;
  nombre: string;
  contacto: string | null;
  correo: string | null;
  telefono: string | null;
  id_pais: number | null;
  id_tipoproveedor: number | null;
  producto: string | null;
  falta_contacto: boolean;
  falta_tipo: boolean;
}

type Cerrar = (guardado: boolean) => void;

export const avisoContacto = shallowReactive({
  abierto: false,
  tipo: "cliente" as TipoEntidad,
  ficha: null as DatosContacto | null,
  cerrar: (() => {}) as Cerrar,
});

// Completas u omitidas "por ahora": no se vuelve a preguntar por ellas hasta recargar la página
const revisadas = new Set<string>();
// De a uno: si se eligen varios seguidos, el siguiente espera a que se cierre el aviso
let turno: Promise<unknown> = Promise.resolve();

const leer = async (tipo: TipoEntidad, id: number) =>
  (await request<DatosContacto>({ method: "get", url: `${import.meta.env.VITE_URL_MAIN}entidad_contacto`, params: { id, tipo } })).data?.[0];

async function revisar(tipo: TipoEntidad, id: number): Promise<DatosContacto | null> {
  const clave = `${tipo}-${id}`;
  if (revisadas.has(clave)) return null;
  // Si no se puede consultar no se interrumpe al usuario: se volverá a revisar la próxima vez que lo elija
  const ficha = await leer(tipo, id);
  if (!ficha) return null;
  revisadas.add(clave);
  if (!ficha.falta_contacto && !ficha.falta_tipo) return null;

  const guardado = await new Promise<boolean>((listo) => {
    Object.assign(avisoContacto, { tipo, ficha, cerrar: listo, abierto: true });
  });
  avisoContacto.abierto = false;
  return guardado ? ((await leer(tipo, id)) ?? null) : null;
}

/** Acepta el id o el objeto elegido (combos con return-object). Devuelve la ficha si el usuario la completó. */
function pedirDatos(tipo: TipoEntidad, elegido: unknown): Promise<DatosContacto | null> {
  const id = Number(elegido && typeof elegido === "object" ? (elegido as { id?: unknown }).id : elegido);
  if (!Number.isInteger(id) || id <= 0) return Promise.resolve(null);
  const resultado = turno.then(() => revisar(tipo, id));
  turno = resultado.catch(() => null);
  return resultado;
}

export const pedirDatosCliente = (elegido: unknown) => pedirDatos("cliente", elegido);
export const pedirDatosProveedor = (elegido: unknown) => pedirDatos("proveedor", elegido);

export const guardarDatosContacto = (data: Record<string, unknown>) =>
  request({ method: "put", url: `${import.meta.env.VITE_URL_MAIN}entidad_contacto`, data });
