import type { NavigationGuardReturn, RouteLocationNormalized } from "vue-router";
import Swal from "sweetalert2";
import { usePermissions } from "@/composables/usePermissions";
import { VIEW_ACTION } from "@/utils/permissionGrants";

export const NO_SCREEN_ACCESS =
  "No tienes acceso a esta pantalla. Pide a un administrador de tu empresa que te lo asigne.";

const missingScreenPermission = (name: string) =>
  `No tienes el permiso ${name} › ${VIEW_ACTION} para abrir esta pantalla. Pide a un administrador de tu empresa que te lo asigne.`;

export default function permissionGuard(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
): NavigationGuardReturn {
  const screen = String(to.meta.menuRoute ?? to.name);
  const { canOpen, screenName } = usePermissions();
  if (to.name === "Main" || canOpen(screen)) return;

  const name = screenName(screen);
  Swal.fire({ icon: "warning", text: name ? missingScreenPermission(name) : NO_SCREEN_ACCESS });
  // Ya dentro del sistema: se queda en la pantalla donde estaba. Recién ingresado (login, enlace directo o
  // ?redirect= a una pantalla sin permiso): va al inicio en vez de quedarse en la pantalla de ingreso.
  const dentroDelSistema = from.matched?.some((r) => r.meta?.requiresAuth) ?? false;
  return dentroDelSistema ? false : { name: "Main" };
}
