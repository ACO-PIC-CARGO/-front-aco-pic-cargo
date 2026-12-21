import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ESPERA_RESPUESTA_MS, avisosEntrePestanas } from "@/utils/avisosPestanas";

// canal en memoria: lo que publica una pestaña lo reciben las demás (nunca ella misma), como el real
class CanalFalso {
  static abiertos: CanalFalso[] = [];
  onmessage: ((evento: MessageEvent) => void) | null = null;
  constructor(public nombre: string) {
    CanalFalso.abiertos.push(this);
  }
  postMessage(data: unknown) {
    CanalFalso.abiertos
      .filter((canal) => canal !== this && canal.nombre === this.nombre)
      .forEach((canal) => queueMicrotask(() => canal.onmessage?.({ data } as MessageEvent)));
  }
  close() {
    CanalFalso.abiertos = CanalFalso.abiertos.filter((canal) => canal !== this);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  CanalFalso.abiertos = [];
  vi.stubGlobal("BroadcastChannel", CanalFalso);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("avisos entre pestañas", () => {
  it("una pestaña nueva (o duplicada) no repite los avisos que otra ya tiene en pantalla", async () => {
    avisosEntrePestanas("aviso-x", () => ["1", "2"], () => {});
    const nueva = avisosEntrePestanas("aviso-x", () => [], () => {});
    const otras = nueva.enOtrasPestanas();
    await vi.advanceTimersByTimeAsync(ESPERA_RESPUESTA_MS);
    expect([...(await otras)]).toEqual(["1", "2"]);
  });

  it("lo que se atiende en una pestaña se quita en las demás, solo del mismo tipo de aviso", async () => {
    const quitados: string[] = [];
    const otroTipo: string[] = [];
    avisosEntrePestanas("aviso-x", () => [], (clave) => quitados.push(clave));
    avisosEntrePestanas("aviso-y", () => [], (clave) => otroTipo.push(clave));
    avisosEntrePestanas("aviso-x", () => [], () => {}).atendido(7, "8");
    await vi.runAllTimersAsync();
    expect(quitados).toEqual(["7", "8"]);
    expect(otroTipo).toEqual([]);
  });

  it("sola (o sin BroadcastChannel) muestra todo como antes", async () => {
    const sola = avisosEntrePestanas("aviso-x", () => [], () => {});
    const otras = sola.enOtrasPestanas();
    await vi.advanceTimersByTimeAsync(ESPERA_RESPUESTA_MS);
    expect((await otras).size).toBe(0);

    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, "BroadcastChannel");
    expect((await avisosEntrePestanas("aviso-x", () => [], () => {}).enOtrasPestanas()).size).toBe(0);
  });
});
