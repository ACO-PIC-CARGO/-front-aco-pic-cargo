import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import DashboardMain from "@/views/dashboard/DashboardMain.vue";
import { mostrarAvisoVigenciaFlete } from "@/views/dashboard/avisoVigenciaFlete";
import axios from "@/api/http";

const route = vi.hoisted(() => ({ name: "Home", params: {}, fullPath: "/" }));
const push = vi.hoisted(() => vi.fn());
const socketHandlers = vi.hoisted(() => ({
  handlers: {} as Record<string, (data: unknown) => void>,
  disconnect: vi.fn(),
}));
vi.mock("vue-router", () => ({ useRoute: () => route, useRouter: () => ({ push }) }));
vi.mock("@/router", () => ({ default: { push, currentRoute: { value: { params: {} } } } }));
vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn(), get: vi.fn() }) }));
vi.mock("socket.io-client", () => ({
  io: () => ({
    on: vi.fn((event: string, handler: (data: unknown) => void) => {
      socketHandlers.handlers[event] = handler;
    }),
    emit: vi.fn(),
    disconnect: socketHandlers.disconnect,
  }),
}));
vi.mock("@/views/dashboard/avisoVigenciaFlete", () => ({ mostrarAvisoVigenciaFlete: vi.fn() }));

let wrapper: VueWrapper | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(axios).mockReset();
  route.name = "Home";
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1, position_code: ["01"] }]));
  sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1, esnuevoflag: false, tienefleteactivo: false, dias_restantes: 2, vigencia: "2026-11-08" }]));
  sessionStorage.setItem("permissions", JSON.stringify({ screens: [], controlled: [] }));
});

afterEach(() => wrapper?.unmount());

async function mountDashboard() {
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = shallowMount(DashboardMain, { global: { plugins: [pinia], stubs: { RouterView: true } } });
  await flushPromises();
}

test("Actualizar vigencia abre el formulario de fecha", async () => {
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
  await mountDashboard();
  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledWith(2, "2026-11-08");
  expect((wrapper!.vm as unknown as { dialogCambiarFecha: boolean }).dialogCambiarFecha).toBe(true);
  expect(push).not.toHaveBeenCalled();
});

test("Configurar flete abre la pantalla de costos", async () => {
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: true, isDismissed: false });
  await mountDashboard();
  expect(push).toHaveBeenCalledWith({ name: "ServiciosCostosFijosLCL" });
});

test("Continuar no abre el formulario ni navega", async () => {
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
  await mountDashboard();
  expect((wrapper!.vm as unknown as { dialogCambiarFecha: boolean }).dialogCambiarFecha).toBe(false);
  expect(push).not.toHaveBeenCalled();
});

test("no muestra el aviso fuera de la página principal", async () => {
  route.name = "newQuote";
  await mountDashboard();
  expect(mostrarAvisoVigenciaFlete).not.toHaveBeenCalled();
});

test("nueva-operacion también se presenta con el contenido del snackbar mejorado", async () => {
  await mountDashboard();

  socketHandlers.handlers["nueva-operacion"]!({ mensaje: "Hay una nueva operación." });
  await flushPromises();

  const vm = wrapper!.vm as unknown as {
    snackbar: boolean;
    tituloMensaje: string;
    dataMensaje: string;
    snackbarColor: string;
  };
  expect(vm.snackbar).toBe(true);
  expect(vm.tituloMensaje).toBe("Nueva operación");
  expect(vm.dataMensaje).toBe("Hay una nueva operación.");
  expect(vm.snackbarColor).toBe("operation");
});

test("leaving the layout closes its server connection, so its handlers stop reading a signed-out session", async () => {
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
  await mountDashboard();

  wrapper!.unmount();
  wrapper = undefined;

  expect(socketHandlers.disconnect).toHaveBeenCalledTimes(1);
});

function branchWith(extra: object) {
  sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1, esnuevoflag: false, dias_restantes: 20, ...extra }]));
}

test("la tarifa grupal por vencer también avisa, con su propia fecha", async () => {
  branchWith({ tienefleteactivo: true, tienefletegrupalactivo: false, dias_restantes_grupal: -3, vigencia_grupal: "30-Nov-2026" });
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
  await mountDashboard();

  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledTimes(1);
  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledWith(-3, "30-Nov-2026", "grupal");
  expect((wrapper!.vm as unknown as { tipoFleteVigencia: string }).tipoFleteVigencia).toBe("grupal");
});

test("con las dos tarifas por vencer, el aviso grupal sale después de cerrar el formulario del individual", async () => {
  branchWith({ tienefleteactivo: false, dias_restantes: 2, vigencia: "08-Dic-2026", tienefletegrupalactivo: false, dias_restantes_grupal: 1, vigencia_grupal: "08-Dic-2026" });
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
  await mountDashboard();
  const vm = wrapper!.vm as unknown as { dialogCambiarFecha: boolean; tipoFleteVigencia: string };

  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledTimes(1);
  expect(vm.tipoFleteVigencia).toBe("individual");

  vm.dialogCambiarFecha = false;
  await flushPromises();

  expect(mostrarAvisoVigenciaFlete).toHaveBeenLastCalledWith(1, "08-Dic-2026", "grupal");
  expect(vm.tipoFleteVigencia).toBe("grupal");
  expect(vm.dialogCambiarFecha).toBe(true);
});

test("Configurar flete grupal abre la pestaña de Flete Grupal", async () => {
  branchWith({ tienefleteactivo: true, tienefletegrupalactivo: false, dias_restantes_grupal: 0, vigencia_grupal: "07-Dic-2026" });
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: true, isDismissed: false });
  await mountDashboard();

  expect(push).toHaveBeenCalledWith({ name: "ServiciosCostosFijosLCL", query: { tab: "fletegrup" } });
});

function sesionPersistente(servidor: object) {
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_user: 9, id_branch: 1, position_code: ["01"] }]));
  branchWith({ tienefleteactivo: false, dias_restantes: 0, vigencia: "08-Dic-2026", tienefletegrupalactivo: true });
  vi.mocked(axios).mockResolvedValue({ data: { data: [{ id: 1, ...servidor }] } } as never);
}

test("con la vigencia ya actualizada en el servidor, una sesión guardada de días atrás no muestra el aviso", async () => {
  sesionPersistente({ tienefleteactivo: true, dias_restantes: 30, vigencia: "09-Ene-2027", tienefletegrupalactivo: true });
  await mountDashboard();

  expect(axios).toHaveBeenCalledWith(expect.objectContaining({ method: "get", url: expect.stringContaining("CargarBranch/9") }));
  expect(mostrarAvisoVigenciaFlete).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem("dataBranch")!)[0]).toMatchObject({ tienefleteactivo: true, vigencia: "09-Ene-2027" });
});

test("el aviso muestra los días que faltan hoy, no los del día en que se inició sesión", async () => {
  sesionPersistente({ tienefleteactivo: false, dias_restantes: -2, vigencia: "08-Dic-2026", tienefletegrupalactivo: true });
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
  await mountDashboard();

  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledWith(-2, "08-Dic-2026");
});

test("si el servidor no responde, avisa con la vigencia guardada", async () => {
  sesionPersistente({});
  vi.mocked(axios).mockRejectedValue(new Error("sin conexión"));
  vi.mocked(mostrarAvisoVigenciaFlete).mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
  await mountDashboard();

  expect(mostrarAvisoVigenciaFlete).toHaveBeenCalledWith(0, "08-Dic-2026");
});

test("una sesión sin datos del flete grupal no muestra ese aviso", async () => {
  branchWith({ tienefleteactivo: true });
  await mountDashboard();

  expect(mostrarAvisoVigenciaFlete).not.toHaveBeenCalled();
});

test("abre sin fallar si la sesión se cerró en otra pestaña", async () => {
  sessionStorage.removeItem("dataUser");
  sessionStorage.removeItem("dataBranch");
  await mountDashboard();
  expect(wrapper!.exists()).toBe(true);
  expect(mostrarAvisoVigenciaFlete).not.toHaveBeenCalled();
});
