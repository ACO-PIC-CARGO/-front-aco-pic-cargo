import type { RouteLocationNormalized } from "vue-router";
import { navegarAVersionNueva } from "@/utils/swUpdate";

// Si se publicó una versión nueva mientras la pestaña estaba abierta, el siguiente cambio de pantalla
// se hace como carga completa: entra con el index.html y los archivos nuevos, sin avisos.
// Debe ir después de los demás guards para usar el destino final (tras sus redirecciones).
export default function newVersionGuard(to: RouteLocationNormalized) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (navegarAVersionNueva(base + to.fullPath)) return false;
  return true;
}
