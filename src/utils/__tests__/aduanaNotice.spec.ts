import { afterEach, expect, test, vi } from "vitest";
import Swal from "sweetalert2";
import { accent, aduanaNotice, pill } from "@/utils/aduanaNotice";

const popup = () => document.querySelector<HTMLElement>(".swal2-popup")!;
const shownButtons = () =>
  [...popup().querySelectorAll<HTMLElement>(".swal2-actions button")].filter((button) => button.style.display !== "none").map((button) => button.textContent);

afterEach(() => {
  Swal.close();
  vi.restoreAllMocks();
});

test("names typed by people are shown as text, never run as markup", () => {
  const typed = '<img src="x" onerror="alert(1)">';

  void aduanaNotice("loss", { title: `¿Quitar ${typed}?`, text: ["Se quita ", accent(typed), " de ", pill(typed)], cancel: "Cancelar" });

  expect(popup().querySelector("img[onerror]")).toBeNull();
  expect(popup().querySelector<HTMLElement>(".swal2-title")!.innerText).toBe(`¿Quitar ${typed}?`);
  expect(popup().querySelector(".swal2-html-container")!.textContent).toBe(`Se quita ${typed} de ${typed}`);
});

test("a notice that only informs has a single way out", () => {
  void aduanaNotice("failure", { title: "No pudimos cargar los impuestos", text: "Revisa tu conexión." });

  expect(shownButtons()).toEqual(["Entendido"]);
});

test("a question that loses work puts the way back first and is only confirmed by its own button", async () => {
  const answer = aduanaNotice("loss", { title: "¿Eliminar esta nota?", confirm: "Eliminar", cancel: "Cancelar" });
  expect(shownButtons()).toEqual(["Cancelar", "Eliminar"]);

  Swal.clickCancel();

  expect((await answer).isConfirmed).toBe(false);
});

test("steps are read in order, with typed names as text, and the notice only closes", () => {
  void aduanaNotice("notice", { title: "No se puede unificar", steps: [["Abre ", accent("<b>12-A</b>")], "Revisa los costos."] });

  expect([...popup().querySelectorAll("ol > li")].map((step) => step.textContent)).toEqual(["Abre <b>12-A</b>", "Revisa los costos."]);
  expect(shownButtons()).toEqual(["Cerrar"]);
});
