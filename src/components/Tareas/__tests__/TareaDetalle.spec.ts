import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

const api = vi.hoisted(() => ({ abrirTarea: vi.fn(), cambiarEstado: vi.fn() }));
vi.mock("../tareasApi", async (original) => ({ ...(await original<typeof import("../tareasApi")>()), ...api }));
vi.mock("@/utils/request", () => ({ notifySuccess: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

import TareaDetalle from "../TareaDetalle.vue";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const detalle = (estado: "PENDIENTE" | "EN_PROCESO") => ({
  estadoflag: true,
  data: [{
    tarea: {
      id: 2, codigo: "TAR-000002", branch_id: 1, titulo: "Revisión de proceso", prioridad: "ALTA", fecha_limite: null, estado,
      avance: null, id_user_crea: 9, creador: "ZURITA", destinatarios: [{ id_user: 22, nombre: "RAMIREZ" }],
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ultimo_comentario: null, ultimo_usuario: null,
      sin_leer: false, soy_creador: false, soy_destinatario: true,
    },
    descripcion: "PRUEBA",
    adjunto: null,
    historial: [],
  }],
});
const montar = () => mount(TareaDetalle, {
  props: { id: 2, socket: { on: vi.fn(), off: vi.fn() } },
  global: { plugins: [createVuetify({ components, directives })] },
});
const boton = (w: ReturnType<typeof montar>, texto: string) => w.findAll("button").find((b) => b.text().trim() === texto);

beforeEach(() => {
  api.abrirTarea.mockReset();
  api.cambiarEstado.mockReset().mockResolvedValue({ estadoflag: true, mensaje: "ok", data: [] });
});

test("una solicitud pendiente se contesta con 'Responder', no con 'En proceso'", async () => {
  api.abrirTarea.mockResolvedValue(detalle("PENDIENTE"));
  const w = montar();
  await flushPromises();
  expect(boton(w, "Responder")).toBeTruthy();
  expect(boton(w, "En proceso")).toBeUndefined();
});

test("'Volver a escribir comentario' abre el formulario con 'Enviar respuesta y finalizar', que cierra la solicitud", async () => {
  api.abrirTarea.mockResolvedValue(detalle("EN_PROCESO"));
  const w = montar();
  await flushPromises();
  expect(boton(w, "Registrar avance")).toBeUndefined();
  await boton(w, "Volver a escribir comentario")!.trigger("click");
  await flushPromises();
  expect(boton(w, "Enviar respuesta")).toBeTruthy();
  await w.find("textarea").setValue("Listo, quedó revisado");
  await boton(w, "Enviar respuesta y finalizar")!.trigger("click");
  await flushPromises();
  expect(api.cambiarEstado).toHaveBeenCalledWith(2, expect.objectContaining({ estado: "FINALIZADO", comentario: "Listo, quedó revisado", avance: null }));
});
