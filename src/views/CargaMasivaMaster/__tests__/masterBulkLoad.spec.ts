import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  COLUMNAS_REQUERIDAS,
  aFecha,
  aNumero,
  aplicarSeleccion,
  armarEnvio,
  codigoMaster,
  cruzar,
  decodificarCsv,
  leerCsv,
  leerExcel,
  mismasFilas,
  pesoKg,
  volumenM3,
  type Catalogos,
} from "../masterBulkLoad";

const catalogos: Catalogos = {
  entity: [
    { id: 10, name: "IBERIA CARGO C.A.", aliases: ["IBERIA CARGO C.A."], tipo: 24 },
    { id: 11, name: "HAPPAG-LLOYD VENEZUELA, C.A.", tipo: 2 },
    { id: 12, name: "GARCIA PAEZ CANDY", aliases: ["GARCIA PAEZ CANDY", "CANDY GARCIA"], personal: true },
    { id: 13, name: "CANDY GARCIA", tipo: 15 },
  ],
  port: [{ id: 20, name: "MAIQUETIA" }, { id: 21, name: "MADRID" }],
  motonave: [],
  shipment: [{ id: 30, name: "Aéreo" }, { id: 31, name: "FCL" }],
  modality: [{ id: 40, name: "Importación" }],
  coin: [{ id: 50, name: "Dólares", symbol: "USD", acronym: "USD" }],
  conditions: [{ id: 2, name: "PREPAID" }],
  transport: [],
};

const ENCABEZADO = [...COLUMNAS_REQUERIDAS, "MEDIO", "PESO", "PESO_UNIDAD", "VOLUMEN", "VOLUMEN_UNIDAD", "FECHA_CREACION", "CERRADO_OPERACIONES", "FECHA_SALIDA"];
const fila = (valores: Record<string, string>) => ENCABEZADO.map((c) => valores[c] ?? "");
const BASE = {
  EXPEDIENTE: "Picv21EM0176",
  MASTER: "075-36640774",
  SENTIDO: "IMPORTACION",
  TIPO_EMBARQUE: "FCL/FCL",
  PUERTO_ORIGEN: "MAIQUETIA",
  NAVIERA: "IBERIA CARGO CA",
  OPERADOR: "CANDY GARCIA",
  MOTONAVE: "AS ANGELINA",
  CONDICION_FLETE: "PREPAID",
  MONEDA_FLETE: "USD $",
  MEDIO: "AEREO",
  PESO: "10",
  PESO_UNIDAD: "LIBRAS",
  VOLUMEN: "45,67",
  VOLUMEN_UNIDAD: "FT",
  FECHA_CREACION: "9/4/2021",
  CERRADO_OPERACIONES: "TRUE",
  FECHA_SALIDA: "29/6/2021",
};

const hoja = (...filas: Record<string, string>[]) => [["MASTER Grid"], ENCABEZADO, ...filas.map(fila)];

describe("celdas del Excel", () => {
  it("takes the correlativo from the expediente number", () => {
    expect(codigoMaster("Picv21EM0176")).toEqual({ year: "2021", nro: 176, code: "2021-00176" });
    expect(codigoMaster("Picv19EA0089")?.code).toBe("2019-00089");
    expect(codigoMaster("SIN NUMERO")).toBeNull();
  });

  it("reads day-first dates, comma decimals and converts to MKS", () => {
    expect(aFecha("18/9/2019")).toBe("2019-09-18");
    expect(aFecha(new Date(Date.UTC(2021, 3, 9)))).toBe("2021-04-09");
    expect(aFecha("31/2/2021")).toBeNull();
    expect(aNumero("45,67")).toBe(45.67);
    expect(aNumero("1.234,5")).toBe(1234.5);
    expect(pesoKg(10, "LIBRAS")).toBeCloseTo(4.5359237);
    expect(volumenM3(1, "FT")).toBeCloseTo(0.0283168);
    expect(volumenM3(1000000, "cm")).toBe(1);
    expect(volumenM3(2, "M")).toBe(2);
  });

  it("parses quoted CSV fields with comma or semicolon separators", () => {
    expect(leerCsv('﻿ID,EXPEDIENTE,AGENTE\r\n1,Picv19EA0089,"PIC 2018, C.A."\r\n')).toEqual([
      ["ID", "EXPEDIENTE", "AGENTE"],
      ["1", "Picv19EA0089", "PIC 2018, C.A."],
    ]);
    expect(leerCsv('ID;EXPEDIENTE;NOTA\n2;Picv20IA0061;"dijo ""ok"""\n')[1]).toEqual(["2", "Picv20IA0061", 'dijo "ok"']);
    expect(decodificarCsv(new Uint8Array([0x45, 0x53, 0x50, 0xd1, 0x41]).buffer)).toBe("ESPÑA");
  });
});

describe("cruce con los catálogos", () => {
  it("matches ignoring accents and punctuation, suggests close names and flags the rest as new", () => {
    expect(cruzar("IMPORTACION", catalogos.modality, "modality")).toEqual({ seleccion: 40, estado: "ok" });
    expect(cruzar("IBERIA CARGO CA", catalogos.entity, "entity", "aerolinea")).toEqual({ seleccion: 10, estado: "ok" });
    expect(cruzar("USD $", catalogos.coin, "coin")).toEqual({ seleccion: 50, estado: "ok" });
    expect(cruzar("HAPAG-LLOYD VENEZUELA, C.A.", catalogos.entity, "entity", "naviera")).toEqual({ seleccion: 11, estado: "sugerido" });
    expect(cruzar("FCL/LCL", catalogos.shipment, "shipment")).toEqual({ seleccion: 31, estado: "sugerido" });
    expect(cruzar("AS ANGELINA", catalogos.motonave, "motonave")).toEqual({ seleccion: "nuevo", estado: "nuevo" });
    expect(cruzar("COLLECT", catalogos.conditions, "conditions")).toEqual({ seleccion: null, estado: "falta" });
    expect(cruzar("", catalogos.port, "port")).toEqual({ seleccion: null, estado: "vacio" });
  });

  it("prefers the entity with the right role when names repeat", () => {
    expect(cruzar("CANDY GARCIA", catalogos.entity, "entity", "operador").seleccion).toBe(12);
  });
});

describe("lectura y envío", () => {
  it("groups repeated expedientes and keeps the first row as the one saved", () => {
    const { filas, descartadas } = leerExcel(
      hoja(BASE, { ...BASE, MASTER: "otro" }, { ...BASE, EXPEDIENTE: "Picv19EA0089" }, { ...BASE, EXPEDIENTE: "" }),
      catalogos,
    );

    expect(filas.map((f) => [f.expediente, f.duplicado, f.principal, f.grupo])).toEqual([
      ["Picv21EM0176", true, true, 1],
      ["Picv21EM0176", true, false, 1],
      ["Picv19EA0089", false, true, 0],
    ]);
    expect(descartadas).toEqual([{ fila: 6, expediente: "", motivo: "No tiene expediente." }]);
    expect(filas[0]!.peso).toBeCloseTo(4.5359237);
  });

  it("reports missing template columns", () => {
    expect(leerExcel([["EXPEDIENTE", "MASTER"]], catalogos).faltanColumnas).toContain("TIPO_EMBARQUE");
  });

  it("changes every row with the same Excel value only when asked", () => {
    const { filas } = leerExcel(hoja(BASE, { ...BASE, EXPEDIENTE: "Picv19EA0089" }, { ...BASE, EXPEDIENTE: "Picv19EA0090", TIPO_EMBARQUE: "LCL/LCL" }), catalogos);
    const iguales = mismasFilas(filas, "id_shipment", "FCL/FCL");

    aplicarSeleccion(iguales, "id_shipment", "nuevo", catalogos.shipment);

    expect(iguales).toHaveLength(2);
    expect(filas.map((f) => f.celdas.id_shipment!.estado)).toEqual(["nuevo", "nuevo", "nuevo"]);
    expect(filas[2]!.celdas.id_shipment!.excel).toBe("LCL/LCL");
  });

  it("a port chosen by hand for every MAIQUETIA is marked as reviewed, not as a suggestion", () => {
    const { filas } = leerExcel(
      hoja({ ...BASE, PUERTO_ORIGEN: "ABIDJAN?" }, { ...BASE, EXPEDIENTE: "Picv19EA0089", PUERTO_ORIGEN: "ABIDJAN?" }),
      { ...catalogos, port: [{ id: 22, name: "ABIDJAN" }] },
    );

    aplicarSeleccion(mismasFilas(filas, "id_port_begin", "ABIDJAN?"), "id_port_begin", 22, [{ id: 22, name: "ABIDJAN" }]);

    expect(filas.map((f) => f.celdas.id_port_begin)).toEqual([
      { excel: "ABIDJAN?", seleccion: 22, estado: "ok" },
      { excel: "ABIDJAN?", seleccion: 22, estado: "ok" },
    ]);
  });

  it("leaves out every row of a repeated expediente and only creates catalog values used by the loaded ones", () => {
    const { filas } = leerExcel(
      hoja(
        { ...BASE, MOTONAVE: "NAVE DEL DUPLICADO" },
        { ...BASE, MASTER: "otra fila", MOTONAVE: "NAVE DEL DUPLICADO" },
        { ...BASE, EXPEDIENTE: "Picv19EA0089", MEDIO: "MARITIMO", NAVIERA: "NUEVA NAVIERA", AGENTE_DE_CARGA: "NUEVA NAVIERA" },
        { ...BASE, EXPEDIENTE: "Picv20IA0061", MOTONAVE: "AS ANGELINA" },
      ),
      catalogos,
    );
    const envio = armarEnvio(filas, "listado.csv");
    const [maritimo, aereo] = envio.expedientes as (Record<string, unknown> & { datos_ingreso: { filas: Record<string, string>[] } })[];

    expect(envio.expedientes.map((e) => e.codigo)).toEqual(["Picv19EA0089", "Picv20IA0061"]);
    expect(maritimo).toMatchObject({ id_naviera: { nuevo: 0 }, id_agent: { nuevo: 0 }, id_aerolinea: null });
    expect(aereo).toMatchObject({
      id_aerolinea: { id: 10 },
      id_naviera: null,
      id_operador: { id: 12 },
      id_motonave: { nuevo: 1 },
      statuslock: true,
      created_at: "2021-04-09",
      fecha_etd: "2021-06-29",
    });
    expect(aereo!.datos_ingreso.filas).toHaveLength(1);
    expect(envio.nuevos.map((n) => ({ ...n, roles: n.roles?.sort() }))).toEqual([
      { catalogo: "entity", name: "NUEVA NAVIERA", roles: ["agent", "naviera"] },
      { catalogo: "motonave", name: "AS ANGELINA", roles: undefined },
    ]);
  });
});

const PLANTILLA = resolve(__dirname, "../../../../carpeta/listados de master.xlsx - Hoja1.csv");

describe.skipIf(!existsSync(PLANTILLA))("plantilla del proyecto", () => {
  it("reads every expediente of the template CSV", () => {
    const rows = leerCsv(decodificarCsv(readFileSync(PLANTILLA).buffer as ArrayBuffer));
    const { filas, descartadas, faltanColumnas } = leerExcel(rows, catalogos);
    const codigos = new Set(filas.map((f) => f.codeMaster));

    expect(faltanColumnas).toEqual([]);
    expect(codigos.size).toBe(537);
    expect(filas.filter((f) => f.duplicado && f.principal)).toHaveLength(15);
    expect(armarEnvio(filas, "plantilla.csv").expedientes).toHaveLength(522);
    expect(descartadas).toHaveLength(1);
    expect(filas.find((f) => f.expediente === "Picv21EM0176")?.codeMaster).toBe("2021-00176");
  });
});
