import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Catalogos } from "../../CargaMasivaMaster/masterBulkLoad";
import { COLUMNAS_HOUSE, amarrar, armarEnvioHouses, desamarrar, leerHouses, mismoExpediente, type MasterCarga } from "../houseBulkLoad";

const catalogos: Catalogos = {
  entity: [
    { id: 10, name: "THE FACTORY HKA CORP.", aliases: ["THE FACTORY HKA CORP."] },
    { id: 11, name: "SEALAND", tipo: 2 },
  ],
  port: [{ id: 20, name: "GUANGZHOU" }],
  motonave: [],
  shipment: [{ id: 30, name: "FCL" }],
  modality: [{ id: 40, name: "Importación" }],
  coin: [],
  conditions: [{ id: 1, name: "COLLECT" }],
  transport: [],
  vendedor: [{ id: 50, name: "SUELEN RAMIREZ" }],
};

const masters: MasterCarga[] = [
  { id: 100, code_master: "2019-00176", codemasteringreso: "Picv19EM0176", nro_mbl: "MEDU1", houses: 0 },
  { id: 101, code_master: "2021-00416", codemasteringreso: "Picv21IM0416", nro_mbl: "212549927", houses: 0 },
];

const ENCABEZADO = [...COLUMNAS_HOUSE, "MEDIO", "PESO", "PESO_UNIDAD", "VIAJE", "FECHA_CREACION"];
const fila = (v: Record<string, string | number>) => ENCABEZADO.map((c) => v[c] ?? "");
const BASE = {
  ID: 32775,
  EXPEDIENTE: "Picv19EM0176",
  MASTER: "MEDU1",
  HOUSE: "HBL-1",
  SENTIDO: "IMPORTACION",
  TIPO_EMBARQUE: "FCL/FCL",
  PUERTO_ORIGEN: "GUANGZHOU",
  CLIENTE: "THE FACTORY HKA CORP.",
  SHIPPER_HOUSE: "PROVEEDOR NUEVO",
  NAVIERA: "SEALAND",
  VENDEDOR: "VENDEDOR SIN USUARIO",
  CONDICION_FLETE: "COLLECT",
  MEDIO: "MARITIMO",
  PESO: 10,
  PESO_UNIDAD: "LIBRAS",
  VIAJE: 9999,
  FECHA_CREACION: "2019-09-06 00:00:00",
};
const hoja = (...filas: Record<string, string | number>[]) => [["HOUSE Grid"], ENCABEZADO, ...filas.map(fila)];

describe("lectura de houses", () => {
  it("links each house to the master whose loaded code is its EXPEDIENTE and leaves the rest without master", () => {
    const { filas, descartadas } = leerHouses(
      hoja(
        BASE,
        { ...BASE, ID: "32776.0", EXPEDIENTE: "Picv21IM0999", MASTER: "212549927" },
        { ...BASE, ID: 32777, EXPEDIENTE: "", MASTER: "" },
        { ...BASE, ID: 32775 },
        { ...BASE, ID: 1, EXPEDIENTE: "Picv19EM0176" },
        { ...BASE, ID: "" },
      ),
      catalogos,
      masters,
      ["1"],
    );

    expect(filas.map((f) => [f.id, f.idMaster, f.amarre, f.sugerido])).toEqual([
      ["32775", 100, "auto", null],
      ["32776", null, null, 101],
      ["32777", null, null, null],
    ]);
    expect(descartadas.map((d) => d.motivo)).toEqual([
      "El ID se repite en el archivo.",
      "Este house ya se cargó en la sucursal.",
      "No tiene ID de house.",
    ]);
  });

  it("matches the catalogs like the masters and never offers to create a seller", () => {
    const { filas } = leerHouses(hoja(BASE), catalogos, masters, []);
    const celdas = filas[0]!.celdas;

    expect(celdas.id_consigner).toMatchObject({ seleccion: 10, estado: "ok" });
    expect(celdas.id_shipment).toMatchObject({ seleccion: 30, estado: "sugerido" });
    expect(celdas.id_proveedor).toMatchObject({ seleccion: "nuevo", estado: "nuevo" });
    expect(celdas.id_vendedor).toMatchObject({ seleccion: null, estado: "falta" });
    expect(filas[0]!.peso).toBeCloseTo(4.5359237);
  });

  it("reports missing template columns", () => {
    expect(leerHouses([["EXPEDIENTE", "ID"]], catalogos, masters, []).faltanColumnas).toContain("HOUSE");
  });
});

describe("amarre y envío", () => {
  it("links the other houses of the same EXPEDIENTE together and can undo a manual link", () => {
    const { filas } = leerHouses(
      hoja({ ...BASE, ID: 1, EXPEDIENTE: "Picv21IM0999" }, { ...BASE, ID: 2, EXPEDIENTE: "PICV21IM0999" }, { ...BASE, ID: 3, EXPEDIENTE: "OTRO" }),
      catalogos,
      masters,
      [],
    );
    const [primero, segundo, otro] = filas;

    expect(mismoExpediente(filas, primero!)).toEqual([segundo]);
    amarrar([primero!, segundo!], 101);
    expect([primero!.amarre, segundo!.idMaster, otro!.idMaster]).toEqual(["manual", 101, null]);
    desamarrar(segundo!);
    expect([segundo!.idMaster, segundo!.amarre]).toEqual([null, null]);
  });

  it("sends only linked houses, with their master, the shipper to create and the Excel row", () => {
    const { filas } = leerHouses(hoja(BASE, { ...BASE, ID: 2, EXPEDIENTE: "" }), catalogos, masters, []);
    const envio = armarEnvioHouses(filas, "listado house.xlsx");
    const [house] = envio.houses as (Record<string, unknown> & { datos_ingreso: { fila: Record<string, string> } })[];

    expect(envio.houses).toHaveLength(1);
    expect(house).toMatchObject({
      codigo: "32775",
      id_master: { id: 100 },
      nro_hbl: "HBL-1",
      id_consigner: { id: 10 },
      id_naviera: { id: 11 },
      id_aerolinea: null,
      id_proveedor: { nuevo: 0 },
      id_vendedor: null,
      nro_viaje: "9999",
      created_at: "2019-09-06",
    });
    expect(house!.datos_ingreso.fila.EXPEDIENTE).toBe("Picv19EM0176");
    expect(envio.nuevos).toEqual([{ catalogo: "entity", name: "PROVEEDOR NUEVO", roles: ["shipper"] }]);
  });
});

const PLANTILLA = resolve(__dirname, "../../../../carpeta/listado house.xlsx");

describe.skipIf(!existsSync(PLANTILLA))("plantilla de houses", () => {
  it("has every column the load needs in its first sheet", async () => {
    const { readSheet } = await import("read-excel-file/node");
    const rows = (await readSheet(PLANTILLA)) as unknown[][];
    const { filas, faltanColumnas } = leerHouses(rows, catalogos, masters, []);

    expect(faltanColumnas).toEqual([]);
    expect(filas.length).toBeGreaterThan(1200);
  });
});
