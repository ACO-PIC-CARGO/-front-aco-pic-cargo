import { pickFirstOption, pickOption, searchAndPick } from "./fields.mjs";

const uniqueDocument = () => String(Date.now()).slice(-8);

export async function fillNewUserData(page, { email }) {
  await pickFirstOption(page, "Tipo de documento (*)");
  await page.getByLabel("N.º de documento (*)", { exact: true }).fill(uniqueDocument());
  await page.getByLabel("Nombres (*)", { exact: true }).fill("Usuario");
  await page.getByLabel("Apellido paterno (*)", { exact: true }).fill("Prueba");
  await page.getByLabel("Apellido materno (*)", { exact: true }).fill("Ocho");
  await page.getByLabel("Teléfono (*)", { exact: true }).fill("999888777");
  await page.getByLabel("Correo personal (*)", { exact: true }).fill(email);
  await pickOption(page, "Sexo (*)", "Masculino");
  await searchAndPick(page, "País (*)", "Peru");
  await page.getByLabel("Dirección (*)", { exact: true }).fill("Av. Prueba 123");
}

// La clave está en la pestaña "Acceso y permisos" (después de Siguiente).
export async function fillNewUserPassword(page, password, confirmation = password) {
  await page.getByLabel("Clave (*)", { exact: true }).fill(password);
  await page.getByLabel("Confirmar clave (*)", { exact: true }).fill(confirmation);
}
