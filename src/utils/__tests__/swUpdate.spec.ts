import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { hayVersionNueva, navegarAVersionNueva, registerServiceWorker, resetSwUpdate } from "@/utils/swUpdate";

let hasController = true;
let onControllerChange: () => void = () => undefined;
let pathname = "/home/main";
const recargar = vi.fn();

const setUp = async () => {
  vi.stubGlobal("navigator", {
    serviceWorker: {
      get controller() {
        return hasController ? {} : null;
      },
      register: vi.fn().mockResolvedValue({ update: vi.fn().mockResolvedValue(undefined) }),
      addEventListener: (_: string, listener: () => void) => (onControllerChange = listener),
    },
  });
  window.history.replaceState(null, "", pathname);
  await registerServiceWorker("/service-worker.js", recargar);
};

beforeEach(() => {
  vi.useFakeTimers();
  resetSwUpdate();
  hasController = true;
  pathname = "/home/main";
  recargar.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("actualización silenciosa", () => {
  test("sin versión nueva las navegaciones siguen siendo normales (SPA)", async () => {
    await setUp();
    const go = vi.fn();
    expect(navegarAVersionNueva("/home/main", go)).toBe(false);
    expect(go).not.toHaveBeenCalled();
  });

  test("con versión nueva, el siguiente cambio de pantalla se hace como carga completa y sin avisos", async () => {
    await setUp();
    onControllerChange();
    expect(hayVersionNueva()).toBe(true);
    // En una pantalla de trabajo no se recarga de golpe: se espera a que el usuario navegue.
    expect(recargar).not.toHaveBeenCalled();

    const go = vi.fn();
    expect(navegarAVersionNueva("/home/FolderBanks/bancos", go)).toBe(true);
    expect(go).toHaveBeenCalledWith("/home/FolderBanks/bancos");
  });

  test("en el login la versión nueva se carga de inmediato", async () => {
    pathname = "/";
    await setUp();
    onControllerChange();
    expect(recargar).toHaveBeenCalledTimes(1);
  });

  test("la primera instalación del Service Worker no cuenta como versión nueva", async () => {
    hasController = false;
    await setUp();
    onControllerChange();
    expect(hayVersionNueva()).toBe(false);
    expect(recargar).not.toHaveBeenCalled();
  });
});
