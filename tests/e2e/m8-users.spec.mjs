import { test, expect } from "./fixtures.mjs";
import { outsideInert, pickOption } from "./support/fields.mjs";
import { acknowledge, waitForPageToSettle } from "./support/page.mjs";
import { fillNewUserData, fillNewUserPassword } from "./support/users.mjs";

const PASSWORD = "Clave-E2e-2026";
const uniqueEmail = (label) => `e2e.m8.${label}.${Date.now()}@example.com`;

const rowWith = (page, text) => page.getByRole("row").filter({ hasText: text });
const tab = (page, name) => page.getByRole("tab", { name });

async function addRole(page, role) {
  await pickOption(page, "Selecciona un rol", role);
  await page.getByRole("button", { name: "Asignar rol" }).click();
}

async function createUser(page, email, roles) {
  await page.goto("/home/usuarios/nuevo");
  await waitForPageToSettle(page);
  await fillNewUserData(page, { email });
  await page.getByRole("button", { name: "Siguiente" }).click();
  await fillNewUserPassword(page, PASSWORD);
  for (const role of roles) await addRole(page, role);
  await page.getByRole("button", { name: "Guardar" }).click();
  await acknowledge(page, /registro correcto/i);
  await expect(page).toHaveURL(/\/home\/usuarios\/listado$/);
}

async function openEditor(page, email) {
  await waitForPageToSettle(page);
  await page.getByRole("textbox", { name: "Buscar" }).fill(email);
  await rowWith(page, email).locator(".mdi-pencil").click();
  await expect(page).toHaveURL(/\/home\/usuarios\/editar\/\d+$/);
  await waitForPageToSettle(page);
  return page.url();
}

async function saveEditor(page) {
  await page.getByRole("button", { name: "Guardar" }).click();
  await acknowledge(page, /actualización correcta/i);
  await expect(page).toHaveURL(/\/home\/usuarios\/listado$/);
}

test("filtering the list by e-mail shows only the users of the session company", async ({ page }) => {
  await page.goto("/home/usuarios/listado");
  await waitForPageToSettle(page);

  await page.getByRole("button", { name: "FILTRAR" }).click();
  const drawer = outsideInert(page, page.getByRole("navigation").filter({ hasText: "Filtrar Registros" }));
  await drawer.getByLabel("Email", { exact: true }).fill("@");
  await drawer.getByRole("button", { name: "Aceptar" }).click();
  await expect(drawer).toBeHidden();

  const search = page.getByRole("textbox", { name: "Buscar" });
  await search.fill("intercontinentalkargo");
  await expect(page.getByText("No data available")).toBeVisible();
  await search.fill("pic-vzla");
  await expect(page.getByText("No data available")).toBeVisible();
  await search.fill("e2e");
  await expect(rowWith(page, "e2e")).not.toHaveCount(0);
});

test("Nuevo moves on to Acceso y permisos, then refuses a short password and a different confirmation", async ({ page }) => {
  const email = uniqueEmail("clave");
  await page.goto("/home/usuarios/nuevo");
  await waitForPageToSettle(page);

  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(tab(page, "Información personal")).toHaveAttribute("aria-selected", "true");

  await fillNewUserData(page, { email });
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(tab(page, "Acceso y permisos")).toHaveAttribute("aria-selected", "true");

  await fillNewUserPassword(page, "1234567");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("La clave debe tener al menos 8 caracteres.")).toBeVisible();

  await fillNewUserPassword(page, PASSWORD, `${PASSWORD}x`);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText(/las claves no coinciden/i)).toBeVisible();

  await fillNewUserPassword(page, PASSWORD);
  await addRole(page, "MASTER PRICING");
  await page.getByRole("button", { name: "Guardar" }).click();
  await acknowledge(page, /registro correcto/i);
  await expect(page).toHaveURL(/\/home\/usuarios\/listado$/);
});

test("Editar switches a user off and back on", async ({ page }) => {
  const email = uniqueEmail("estado");
  await createUser(page, email, ["MASTER PRICING"]);
  const editorUrl = await openEditor(page, email);

  await tab(page, "Acceso y permisos").click();
  const activeSwitch = page.getByRole("checkbox", { name: "Activo" });
  await expect(activeSwitch).toBeChecked();
  await activeSwitch.uncheck();
  await expect(page.getByRole("checkbox", { name: "Inactivo" })).not.toBeChecked();
  await saveEditor(page);

  await page.goto(editorUrl);
  await waitForPageToSettle(page);
  await tab(page, "Acceso y permisos").click();
  const inactiveSwitch = page.getByRole("checkbox", { name: "Inactivo" });
  await expect(inactiveSwitch).not.toBeChecked();
  await inactiveSwitch.check();
  await saveEditor(page);

  await page.getByRole("textbox", { name: "Buscar" }).fill(email);
  await expect(rowWith(page, email)).toContainText("Activo");
});

test("removing a role in Editar removes that role and keeps the others", async ({ page }) => {
  const email = uniqueEmail("roles");
  await createUser(page, email, ["MASTER PRICING", "MASTER OPERATIVO"]);
  const editorUrl = await openEditor(page, email);
  const removeRole = (name) => page.getByRole("button", { name: `Quitar ${name}` });

  await tab(page, "Acceso y permisos").click();
  await addRole(page, "MASTER ADMINISTRATIVO");
  await removeRole("MASTER PRICING").click();
  await removeRole("MASTER ADMINISTRATIVO").click();

  await expect(removeRole("MASTER OPERATIVO")).toHaveCount(1);
  await expect(removeRole("MASTER PRICING")).toHaveCount(0);
  await expect(removeRole("MASTER ADMINISTRATIVO")).toHaveCount(0);
  await saveEditor(page);

  await page.goto(editorUrl);
  await waitForPageToSettle(page);
  await tab(page, "Acceso y permisos").click();
  await expect(removeRole("MASTER OPERATIVO")).toHaveCount(1);
  await expect(removeRole("MASTER PRICING")).toHaveCount(0);
  await expect(removeRole("MASTER ADMINISTRATIVO")).toHaveCount(0);
});
