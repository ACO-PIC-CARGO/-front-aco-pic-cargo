import { reactive } from "vue";
import { request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";

// "Notas para pagos" del proveedor: se escriben en su ficha y salen solas en la solicitud de pago
// y en el listado móvil. Se cargan una vez por proveedor y se comparten entre pantallas.
const notas = reactive<Record<number, string>>({});
const cargados = new Set<number>();
const enCurso = new Map<number, Promise<void>>();

const URL_LISTAR = "proveedor_notas_pago";
const URL_GUARDAR = "proveedor_nota_pago";

function idsValidos(ids: Iterable<unknown>) {
  return [...new Set([...ids].map(Number).filter((id) => Number.isInteger(id) && id > 0))];
}

async function cargar(ids: number[]) {
  const res = await request<{ id: number; nota_pago: string | null }>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + URL_LISTAR,
    params: { ids: ids.join(",") },
  });
  if (res.estadoflag === false) {
    // sin conexión o sin sesión: se vuelve a intentar la próxima vez
    ids.forEach((id) => cargados.delete(id));
    return;
  }
  ids.forEach((id) => delete notas[id]);
  (res.data ?? []).forEach((fila) => {
    if (fila.nota_pago) notas[Number(fila.id)] = fila.nota_pago;
  });
}

/** Carga las notas de los proveedores que aún no se pidieron (o de todos con `forzar`). */
function asegurar(ids: Iterable<unknown>, forzar = false): Promise<void> {
  const pendientes = idsValidos(ids).filter((id) => forzar || !cargados.has(id));
  if (!pendientes.length) {
    return Promise.all(idsValidos(ids).map((id) => enCurso.get(id)).filter(Boolean)).then(() => undefined);
  }
  pendientes.forEach((id) => cargados.add(id));
  const promesa = cargar(pendientes).finally(() => pendientes.forEach((id) => enCurso.delete(id)));
  pendientes.forEach((id) => enCurso.set(id, promesa));
  return promesa;
}

function notaDe(id: unknown): string {
  return notas[Number(id)] ?? "";
}

/** Guarda la nota del proveedor; devuelve la respuesta para que quien llama avise si falló. */
async function guardar(id: unknown, nota: string | null | undefined): Promise<ApiResponse<unknown[]>> {
  const res = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + URL_GUARDAR,
    data: { id: Number(id), nota_pago: nota ?? "" },
  });
  if (res.estadoflag) {
    const texto = (nota ?? "").trim();
    if (texto) notas[Number(id)] = texto;
    else delete notas[Number(id)];
    cargados.add(Number(id));
  }
  return res;
}

export function useNotasPagoProveedor() {
  return { asegurar, notaDe, guardar };
}
