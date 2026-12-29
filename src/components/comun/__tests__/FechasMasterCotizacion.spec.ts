import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import FechasMasterCotizacion from "@/components/comun/FechasMasterCotizacion.vue";
import { URL_MAIN, accepted, httpMock } from "@/stores/__tests__/catalogHttp";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({}) } }));

const montar = async (props = {}, datos = {}) => {
  httpMock.mockImplementation(async () => ({
    data: accepted([{ code_master: "2027-00013", fecha_etd: "2027-01-10", fecha_eta: null, cerrado: false, ...datos }]),
  }));
  const wrapper = mount(FechasMasterCotizacion, {
    props: { tipo: "pricing", quoteId: 5, editable: true, ...props },
    global: { plugins: [createVuetify({ components, directives })] },
  });
  await flushPromises();
  return wrapper;
};
const campos = (wrapper: Awaited<ReturnType<typeof montar>>) => wrapper.findAllComponents({ name: "FormatFecha" });
const guardar = (wrapper: Awaited<ReturnType<typeof montar>>) => wrapper.findAll("button").find((b) => b.text().includes("Guardar fechas"));

beforeEach(() => vi.clearAllMocks());

test("muestra las fechas del máster y guarda solo cuando cambian", async () => {
  const wrapper = await montar();
  expect(campos(wrapper)[0]!.props("modelValue")).toBe("2027-01-10");
  expect(guardar(wrapper)!.attributes("disabled")).toBeDefined();
  campos(wrapper)[1]!.vm.$emit("update:modelValue", "2027-02-05");
  await flushPromises();
  await guardar(wrapper)!.trigger("click");
  expect(httpMock.mock.calls[1]![0]).toMatchObject({
    method: "put", url: `${URL_MAIN}quote_master_fechas/5`, data: { fecha_etd: "2027-01-10", fecha_eta: "2027-02-05" },
  });
});

test("no guarda una ETA anterior a la ETD", async () => {
  const wrapper = await montar();
  campos(wrapper)[1]!.vm.$emit("update:modelValue", "2027-01-01");
  await flushPromises();
  expect(guardar(wrapper)!.attributes("disabled")).toBeDefined();
});

test("sin permiso o con el expediente cerrado solo se ven, y Aduanas usa su propia ruta", async () => {
  expect(guardar(await montar({ editable: false }))).toBeUndefined();
  const cerrado = await montar({ tipo: "aduana" }, { cerrado: true });
  expect(guardar(cerrado)).toBeUndefined();
  expect(cerrado.text()).toContain("Expediente cerrado");
  expect(httpMock.mock.calls.at(-1)![0].url).toBe(`${URL_MAIN}aduana_quote_master_fechas/5`);
});
