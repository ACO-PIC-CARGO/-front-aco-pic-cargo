import Swal from "sweetalert2";

const RELOADS_KEY = "staleBuildReloads";
const FORGET_RELOADS_AFTER_MS = 60_000;
// Un despliegue deja el sitio incompleto unos segundos: recargar una sola vez, al instante, volvía a fallar.
const RELOAD_WAITS_MS = [0, 5_000, 15_000];

let reloading = false;

export const isReloadingIntoNewBuild = (): boolean => reloading;

const readReloads = (now: number): number => {
  try {
    const { count, at } = JSON.parse(sessionStorage.getItem(RELOADS_KEY) ?? "null") as { count: number; at: number };
    return now - at < FORGET_RELOADS_AFTER_MS ? count : 0;
  } catch {
    return 0;
  }
};

const showWaiting = () =>
  Swal.fire({
    title: "Cargando la pantalla…",
    text: "Está tardando más de lo normal. Se volverá a intentar en unos segundos.",
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => Swal.showLoading(),
  });

const showGaveUp = async (reload: () => void) => {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    title: "No se pudo abrir la pantalla",
    text: "Revisa tu conexión a internet y vuelve a intentarlo.",
    confirmButtonText: "Volver a intentar",
    showCancelButton: true,
    cancelButtonText: "Cerrar",
  });
  if (!isConfirmed) return;
  sessionStorage.removeItem(RELOADS_KEY);
  reload();
};

export function reloadIntoNewBuild(
  failedChunkLoad: Event,
  now = Date.now(),
  reload = () => window.location.reload(),
): void {
  // Una pantalla pide varios archivos a la vez: los demás fallos esperan la misma recarga.
  if (reloading) return failedChunkLoad.preventDefault();

  const reloads = readReloads(now);
  const wait = RELOAD_WAITS_MS[reloads];
  if (wait === undefined) {
    // Sin preventDefault: el error llega a Sentry.
    if (!Swal.isVisible()) void showGaveUp(reload);
    return;
  }

  failedChunkLoad.preventDefault();
  sessionStorage.setItem(RELOADS_KEY, JSON.stringify({ count: reloads + 1, at: now + wait }));
  reloading = true;
  if (!wait) return reload();
  void showWaiting();
  setTimeout(reload, wait);
}
