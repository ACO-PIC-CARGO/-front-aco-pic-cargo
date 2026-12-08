// Actualización silenciosa de la app (sin avisos):
//  - El Service Worker nuevo se activa solo (skipWaiting) y el index.html siempre se pide a la red,
//    así que al abrir o recargar el sistema siempre se entra a la última versión.
//  - Las pestañas que ya estaban abiertas siguen con el JS viejo en memoria: se pasan a la versión
//    nueva en el siguiente cambio de pantalla (como una navegación normal, sin perder formularios),
//    o de inmediato si están en el login.

const CHECK_EVERY_MS = 30 * 60_000;

let registration: ServiceWorkerRegistration | null = null;
let versionNueva = false;

export const hayVersionNueva = () => versionNueva;

export const checkForUpdate = () => registration?.update().catch(() => undefined);

const estaEnLogin = () => window.location.pathname === "/";

// Llamado desde el router antes de cada navegación. Si hay versión nueva, hace la navegación como
// carga completa (trae el index.html nuevo) y devuelve true para cancelar la navegación SPA.
export const navegarAVersionNueva = (destino: string, go = (href: string) => window.location.assign(href)) => {
  if (!versionNueva) return false;
  go(destino);
  return true;
};

export const registerServiceWorker = async (
  url: string,
  recargar = () => window.location.reload(),
) => {
  if (!("serviceWorker" in navigator)) return;

  // Sin controlador previo es la primera instalación: no hay versión vieja que reemplazar.
  const teniaVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!teniaVersion || versionNueva) return;
    versionNueva = true;
    if (estaEnLogin()) recargar();
  });

  try {
    registration = await navigator.serviceWorker.register(url);
  } catch (error) {
    console.error("Error during service worker registration:", error);
    return;
  }

  setInterval(checkForUpdate, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });
};

// Solo para pruebas: vuelve al estado inicial.
export const resetSwUpdate = () => {
  registration = null;
  versionNueva = false;
};
