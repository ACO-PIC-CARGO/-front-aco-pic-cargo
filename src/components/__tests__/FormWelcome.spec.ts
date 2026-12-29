import { beforeEach, expect, test } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import FormWelcome from "@/components/FormWelcome.vue";

beforeEach(() => sessionStorage.clear());

test("greets without failing when the session was closed in another tab", () => {
  expect(mount(FormWelcome).text()).toContain("Bienvenid");
});

test("greets a woman with the feminine form", async () => {
  sessionStorage.setItem("dataUser", JSON.stringify([{ names: "ANA PEREZ", id_sex: 2 }]));

  const wrapper = mount(FormWelcome);
  await nextTick();

  expect(wrapper.text()).toContain("Bienvenida");
});
