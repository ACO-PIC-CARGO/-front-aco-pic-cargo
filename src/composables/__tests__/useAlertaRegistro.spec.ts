import { expect, test } from "vitest";
import { infoDeAviso } from "../useAlertaRegistro";

test("el aviso de cotización de Pricing se anota con su código y cliente, y la misma clave que el servidor", () => {
  const info = infoDeAviso("aviso-cotizacion", "COTIZACION", { notification_id: 77, quote_code: "16698-P", client_name: "SEGUNDO DELGADO" });
  expect(info.clave).toBe("COTIZACION:77");
  expect(info.titulo).toBe("16698-P · SEGUNDO DELGADO");
});

test("un aviso sin datos para el título no inventa uno", () => {
  expect(infoDeAviso("aviso-tarea", "TAREA", { id: 5 }).titulo).toBeNull();
});

test("una lista de 20 cotizaciones se guarda completa y se vuelve a anotar si cambia cuántas son", () => {
  const lista = Array.from({ length: 20 }, (_, i) => ({ notification_id: i + 1, quote_code: `COT-${i + 1}` }));
  const info = infoDeAviso("cotizacion-bot", "COTIZACION_BOT", lista[0], lista);
  expect((info.datos as { lista: unknown[] }).lista).toHaveLength(20);
  expect(info.instancia).toBe(20);
  const sola = infoDeAviso("cotizacion-bot", "COTIZACION_BOT", lista[0], [lista[0]]);
  expect(sola.datos).toBe(lista[0]);
  expect(sola.instancia).toBeUndefined();
});
