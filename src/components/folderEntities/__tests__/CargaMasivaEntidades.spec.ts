import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import Swal from "sweetalert2";
import CargaMasivaEntidades from "@/components/folderEntities/CargaMasivaEntidades.vue";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({ isConfirmed: true }) } }));
vi.mock("read-excel-file/browser", () => ({ readSheet: vi.fn(async () => [["Documento (*)"], [""]]) }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

type Enviada = { fila: number; valores: { documento: string } };
// Como el servidor: falta el documento, o está repetido entre las filas enviadas
const revisar = (filas: Enviada[]) =>
  filas.map(({ fila, valores }, i) => {
    const repetida = filas.slice(0, i).find((f) => f.valores.documento === valores.documento);
    const documento = !valores.documento ? "Falta: Documento." : repetida ? `Documento repetido: también está en la fila ${repetida.fila}.` : "";
    return { fila, valores, errores: documento ? { documento } : {}, avisos: [] };
  });
const envios = () => httpMock.mock.calls.map(([config]) => (config.data as { filas?: Enviada[] }).filas);
let wrapper: VueWrapper;
let falla: boolean;

beforeEach(async () => {
  vi.clearAllMocks();
  falla = false;
  httpMock.mockImplementation(async (config) => {
    if (falla) return { data: { estadoflag: false, mensaje: "Sin conexión.", tipomensaje: "TMSGADV", data: [] } };
    const filas = (config.data as { filas?: Enviada[] }).filas ?? ["", "J1", "J2"].map((documento, i) => ({ fila: i + 2, valores: { documento } }));
    return { data: accepted(config.url!.endsWith("/validar") ? revisar(filas) : filas.map(({ fila }) => ({ fila, registrado: true, detalle: "Registrado." }))) };
  });
  wrapper = mount(CargaMasivaEntidades, { props: { tipo: "cliente" }, global: { plugins: [createVuetify({ components, directives })] } });
  wrapper.findComponent({ name: "VFileInput" }).vm.$emit("update:modelValue", new File(["x"], "c.xlsx"));
  await vi.waitFor(() => expect(wrapper.text()).toContain("3. Revisa los datos"));
});
afterEach(() => wrapper.unmount());

const campo = (fila: number) => wrapper.find<HTMLInputElement>(`input[aria-label="Documento de la fila ${fila}"]`);
const escribir = async (fila: number, documento: string) => {
  await campo(fila).setValue(documento);
  await campo(fila).trigger("change");
  await flushPromises();
};

test("al escribir el documento que faltaba, la fila queda lista y se registra con él", async () => {
  expect(wrapper.text()).toContain("Falta: Documento.");
  await escribir(2, " J9 ");
  expect(envios()[1]!.map(({ fila, valores }) => [fila, valores.documento])).toEqual([[2, "J9"]]);
  expect(wrapper.text()).toContain("3 clientes listos");

  await wrapper.findAll("button").find((b) => b.text().includes("Registrar 3 clientes"))!.trigger("click");
  await flushPromises();
  expect(envios().at(-1)!.map(({ valores }) => valores.documento)).toEqual(["J9", "J1", "J2"]);
});

test("avisa si repite el de otra fila, y al quitar esa fila deja de estar repetido", async () => {
  await escribir(4, "J1");
  expect(wrapper.text()).toContain("también está en la fila 3");
  await wrapper.find('[aria-label="Quitar la fila 3"]').trigger("click");
  await flushPromises();
  expect(wrapper.text()).not.toContain("Documento repetido");
});

test("si no se pudo revisar, vuelve el documento anterior", async () => {
  falla = true;
  await escribir(3, "J7");
  expect(campo(3).element.value).toBe("J1");
});

test.each([
  ["Agente de Aduanas", true, ["Agente de Aduanas", "Agente de Aduanas"]],
  ["Agente de Aduanas", false, ["Agente de Aduanas", "AGENTE ADUANAL"]],
  [null, true, [null, null]],
])(
  "escoge el tipo de proveedor (%s) y ofrece cambiar las filas iguales (%s)",
  async (elegido, todas, esperado) => {
    wrapper.unmount();
    const listas = { tipo_proveedor: ["Agente de Aduanas", "Shipper"] };
    const tipos = ["AGENTE ADUANAL", "AGENTE ADUANAL", "Shipper"];
    httpMock.mockImplementation(async (config) => {
      const filas = ((config.data as { filas?: { fila: number; valores: Record<string, string> }[] }).filas
        ?? tipos.map((tipo_proveedor, i) => ({ fila: i + 2, valores: { tipo_proveedor, documento: `J${i}` } })));
      return {
        data: {
          ...accepted(filas.map(({ fila, valores }) => ({
            fila, valores, avisos: [],
            errores: !valores.tipo_proveedor || listas.tipo_proveedor.includes(valores.tipo_proveedor) ? {} : { tipo_proveedor: `«${valores.tipo_proveedor}» no está en la lista.` },
          }))),
          listas,
        },
      };
    });
    vi.mocked(Swal.fire).mockResolvedValueOnce({ isConfirmed: todas } as never);
    wrapper = mount(CargaMasivaEntidades, { props: { tipo: "proveedor" }, global: { plugins: [createVuetify({ components, directives })] } });
    wrapper.findComponent({ name: "VFileInput" }).vm.$emit("update:modelValue", new File(["x"], "p.xlsx"));
    await vi.waitFor(() => expect(wrapper.text()).toContain("2 filas con errores"));

    const combo = wrapper.findAllComponents({ name: "VAutocomplete" })[0]!;
    expect(combo.props("items")).toEqual(listas.tipo_proveedor);
    combo.vm.$emit("update:modelValue", elegido);
    await flushPromises();
    expect(wrapper.findAllComponents({ name: "VAutocomplete" }).slice(0, 2).map((c) => c.props("modelValue"))).toEqual(esperado);
    expect(wrapper.text()).toContain(todas ? "3 proveedores listos" : "2 proveedores listos");
  },
);

test.each([["ESTADOS UNIDOS"], [null]])("en clientes escoge el país correcto o lo deja en blanco (%s)", async (elegido) => {
  wrapper.unmount();
  const pais = ["ESTADOS UNIDOS", "VENEZUELA"];
  httpMock.mockImplementation(async (config) => {
    const filas = (config.data as { filas?: { fila: number; valores: Record<string, string> }[] }).filas
      ?? [{ fila: 52, valores: { documento: "11111", pais: "ESTADOS UNIDOS DE NORTEAMERICA" } }];
    const revisadas = filas.map(({ fila, valores }) => ({
      fila, valores, avisos: [], errores: !valores.pais || pais.includes(valores.pais) ? {} : { pais: `«${valores.pais}» no está en la lista.` },
    }));
    return { data: { ...accepted(revisadas), listas: { pais } } };
  });
  wrapper = mount(CargaMasivaEntidades, { props: { tipo: "cliente" }, global: { plugins: [createVuetify({ components, directives })] } });
  wrapper.findComponent({ name: "VFileInput" }).vm.$emit("update:modelValue", new File(["x"], "c.xlsx"));
  await vi.waitFor(() => expect(wrapper.text()).toContain("no está en la lista"));

  const combos = wrapper.findAllComponents({ name: "VAutocomplete" });
  expect(combos).toHaveLength(1);
  combos[0]!.vm.$emit("update:modelValue", elegido);
  await flushPromises();
  expect(envios().at(-1)![0]!.valores).toMatchObject({ documento: "11111", pais: elegido ?? "" });
  expect(wrapper.text()).toContain("1 cliente listo");
});

test("al escribir un documento de relleno envía también los ya numerados y muestra el número que le tocó", async () => {
  await escribir(3, "RUC O RIF-1");
  httpMock.mockImplementation(async (config) => ({
    data: accepted((config.data as { filas: Enviada[] }).filas.map(({ fila, valores }) => ({
      fila, errores: {}, avisos: [], valores: { documento: fila === 2 ? "RUC O RIF-2" : valores.documento },
    }))),
  }));
  await escribir(2, "RUC O RIF");
  expect(envios().at(-1)!.map(({ fila }) => fila)).toEqual([2, 3]);
  expect(campo(2).element.value).toBe("RUC O RIF-2");
});

test("se puede ordenar por la columna Revisión: los errores primero o al final", async () => {
  await escribir(2, "J9");
  await escribir(3, "");
  const orden = () => wrapper.findAll("tbody tr").map((tr) => tr.find("td").text());
  const titulo = wrapper.findAll("th").find((th) => th.text().includes("Revisión"))!;
  expect(orden()).toEqual(["2", "3", "4"]);
  await titulo.trigger("click");
  expect(orden()[0]).toBe("3");
  await titulo.trigger("click");
  expect(orden().at(-1)).toBe("3");
});
