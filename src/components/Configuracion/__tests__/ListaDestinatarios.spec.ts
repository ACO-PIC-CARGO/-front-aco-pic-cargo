import { expect, test } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import ListaDestinatarios from "@/components/Configuracion/ListaDestinatarios.vue";
import type { GrupoLista } from "@/components/Configuracion/ListaDestinatarios.vue";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Juan tiene los dos roles: marcarlo en uno lo marca en ambos
const grupos: GrupoLista[] = [
  { key: "adm", title: "Administrador", items: [{ value: 1, title: "Juan Perez (juan@x.com)" }, { value: 2, title: "Ana Ruiz (ana@x.com)" }] },
  { key: "ope", title: "Operaciones", items: [{ value: 1, title: "Juan Perez (juan@x.com)" }, { value: 3, title: "Luis Vega (luis@x.com)" }] },
];

const montar = (seleccion: number[] = []) => {
  const wrapper = mount(ListaDestinatarios, {
    props: { grupos, modelValue: seleccion, "onUpdate:modelValue": (v: number[]) => wrapper.setProps({ modelValue: v }) },
    global: { plugins: [createVuetify({ components, directives })] },
  });
  return wrapper;
};
const marcarCasilla = async (input: ReturnType<ReturnType<typeof montar>["find"]>) => {
  await input.trigger("click");
  await input.trigger("input");
  await flushPromises();
};
const elegidos = (wrapper: ReturnType<typeof montar>) => [...(wrapper.props("modelValue") as number[])].sort();
const casillaDeGrupo = (wrapper: ReturnType<typeof montar>, titulo: string) =>
  wrapper.findAll(".ldest__fila--grupo").find((f) => f.text().includes(titulo))!.find("input");

test("marking a role marks all its users, and Seleccionar todos marks every user once", async () => {
  const wrapper = montar();
  await flushPromises();
  await marcarCasilla(casillaDeGrupo(wrapper, "Administrador"));
  expect(elegidos(wrapper)).toEqual([1, 2]);

  // Operaciones queda a medias: Juan ya está marcado por Administrador
  expect(wrapper.findAll(".ldest__fila--grupo").find((f) => f.text().includes("Operaciones"))!.text()).toContain("1 de 2");

  await marcarCasilla(wrapper.find(".ldest__todos input"));
  expect(elegidos(wrapper)).toEqual([1, 2, 3]);
  expect(wrapper.text()).toContain("3 de 3 elegidos");
  wrapper.unmount();
});

test("searching opens the matching roles and Seleccionar los encontrados marks only those", async () => {
  const wrapper = montar();
  await wrapper.find("input[type='text']").setValue("luis");
  await flushPromises();
  expect(wrapper.text()).toContain("Luis Vega");
  expect(wrapper.text()).not.toContain("Ana Ruiz");
  await marcarCasilla(wrapper.find(".ldest__todos input"));
  expect(elegidos(wrapper)).toEqual([3]);
  wrapper.unmount();
});

test("unico: picking a user replaces the previous one and there are no select-all or role boxes", async () => {
  const wrapper = mount(ListaDestinatarios, {
    props: { grupos, unico: true, modelValue: [] as number[], "onUpdate:modelValue": (v: number[]) => wrapper.setProps({ modelValue: v }) },
    global: { plugins: [createVuetify({ components, directives })] },
  });
  const buscar = async (texto: string) => {
    await wrapper.find("input[type='text']").setValue(texto);
    await flushPromises();
  };
  const fila = (nombre: string) => wrapper.findAll("label.ldest__fila").find((f) => f.text().includes(nombre))!.find("input");
  await buscar("ana");
  expect(wrapper.find(".ldest__todos").exists()).toBe(false);
  expect(wrapper.find(".ldest__fila--grupo input").exists()).toBe(false);
  await marcarCasilla(fila("Ana Ruiz"));
  expect(wrapper.props("modelValue")).toEqual([2]);
  await buscar("luis");
  await marcarCasilla(fila("Luis Vega"));
  expect(wrapper.props("modelValue")).toEqual([3]);
  wrapper.unmount();
});

test("cada rol tiene un botón 'Ver usuarios' que muestra y oculta sus usuarios", async () => {
  const wrapper = montar();
  await flushPromises();
  const boton = () => wrapper.findAll(".ldest__fila--grupo").find((f) => f.text().includes("Administrador"))!.find(".ldest__ver");
  expect(boton().text()).toContain("Ver usuarios");
  expect(boton().attributes("aria-expanded")).toBe("false");
  await boton().trigger("click");
  await flushPromises();
  expect(boton().text()).toContain("Ocultar usuarios");
  expect(boton().attributes("aria-expanded")).toBe("true");
});
