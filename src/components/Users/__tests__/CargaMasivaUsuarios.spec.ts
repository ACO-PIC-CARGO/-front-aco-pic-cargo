import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import CargaMasivaUsuarios from "@/components/Users/CargaMasivaUsuarios.vue";
import { enGrupos, matrizDeTexto } from "@/components/comun/cargaMasiva";
import { COLUMNAS } from "@/components/Users/usersBulkLoad";
import { URL_MAIN, accepted, httpMock } from "@/stores/__tests__/catalogHttp";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({ isConfirmed: true }) } }));
vi.mock("read-excel-file/browser", () => ({ readSheet: vi.fn(async () => [["Correo (*)"], ["ana@empresa.com"]]) }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const fila = (n: number, correo: string, errores = {}) => ({
  fila: n,
  valores: { ...Object.fromEntries(COLUMNAS.map(({ key }) => [key, "x"])), correo, clave: "Secreta-123" },
  errores,
  avisos: [],
});
let wrapper: VueWrapper;
let lugares: number | null;

beforeEach(() => {
  vi.clearAllMocks();
  lugares = null;
  httpMock.mockImplementation(async (config) => ({
    data: config.url.endsWith("/validar")
      ? { ...accepted([fila(2, "ana@empresa.com"), fila(3, "mal", { correo: "El correo no está bien escrito." })]), lugares }
      : accepted([{ fila: 2, registrado: true, correo_enviado: true, detalle: "Registrado." }]),
  }));
  wrapper = mount(CargaMasivaUsuarios, { global: { plugins: [createVuetify({ components, directives })] } });
});
afterEach(() => wrapper.unmount());

const subir = async () => {
  wrapper.findComponent({ name: "VFileInput" }).vm.$emit("update:modelValue", new File(["x"], "u.xlsx"));
  await vi.waitFor(() => expect(wrapper.text()).toContain("3. Revisa los datos"));
};
const boton = (texto: string) => wrapper.findAll("button").find((b) => b.text().includes(texto))!;

test("muestra los datos y los errores antes de registrar, sin mostrar la clave", async () => {
  await subir();
  expect(wrapper.text()).toContain("1 usuario listo");
  expect(wrapper.text()).toContain("El correo no está bien escrito.");
  expect(wrapper.text()).not.toContain("Secreta-123");
  expect(httpMock).toHaveBeenCalledTimes(1);
});

test("registra solo las filas listas y muestra el resultado", async () => {
  await subir();
  await boton("Registrar 1 usuario").trigger("click");
  await flushPromises();
  const envio = httpMock.mock.calls[1]![0];
  expect(envio.url).toBe(`${URL_MAIN}usuarios_carga_masiva`);
  expect((envio.data as { filas: { fila: number }[] }).filas.map((f) => f.fila)).toEqual([2]);
  expect(wrapper.text()).toContain("Registramos 1 de 1 usuario.");
});

test("no deja registrar más usuarios que los que permite el plan", async () => {
  lugares = 0;
  await subir();
  expect(boton("Registrar 1 usuario").attributes("disabled")).toBeDefined();
});

test("las celdas viajan como texto y los grupos no pierden filas", () => {
  expect(matrizDeTexto([[null, 987, new Date("1990-03-05T00:00:00Z"), "a"]] as never)).toEqual([["", "987", "1990-03-05", "a"]]);
  expect(enGrupos([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
});
