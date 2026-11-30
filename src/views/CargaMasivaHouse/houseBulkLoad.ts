// Carga masiva de houses: cada house se amarra al master cuyo código de ingreso es su EXPEDIENTE.
import {
  aFecha,
  aNumero,
  aTexto,
  colectorNuevos,
  compacto,
  cruzar,
  esAereo,
  normalizar,
  pesoKg,
  volumenM3,
  type CampoCatalogo,
  type CeldaCatalogo,
  type Catalogos,
  type Cruce,
  type Nuevo,
  type OpcionCatalogo,
  type Rol,
} from "../CargaMasivaMaster/masterBulkLoad";

export interface MasterCarga {
  id: number;
  code_master: string;
  codemasteringreso: string | null;
  nro_mbl: string | null;
  houses: number;
}

/** Campos del house que vienen de un catálogo (mismo orden que el formulario de house) */
export const CAMPOS_HOUSE: readonly CampoCatalogo[] = [
  { campo: "id_modality", columna: "SENTIDO", titulo: "Sentido", catalogo: "modality" },
  { campo: "id_shipment", columna: "TIPO_EMBARQUE", titulo: "Tipo de embarque", catalogo: "shipment" },
  { campo: "id_port_begin", columna: "PUERTO_ORIGEN", titulo: "Puerto origen", catalogo: "port" },
  { campo: "id_port_end", columna: "PUERTO_DESCARGA", titulo: "Puerto descarga", catalogo: "port" },
  { campo: "id_proveedor", columna: "SHIPPER_HOUSE", titulo: "Shipper", catalogo: "entity", rol: "shipper" },
  { campo: "id_consigner", columna: "CLIENTE", titulo: "Cliente", catalogo: "entity", rol: "cliente" },
  { campo: "id_consigner_real", columna: "CONSIGNEE_HOUSE", titulo: "Consignatario", catalogo: "entity", rol: "cliente" },
  { campo: "id_notify", columna: "NOTIFY_HOUSE", titulo: "Notify", catalogo: "entity", rol: "cliente" },
  { campo: "id_agent", columna: "AGENTE_INTERNO", titulo: "Agente", catalogo: "entity", rol: "agent" },
  { campo: "id_transportista", columna: "NAVIERA", titulo: "Naviera / Aerolínea", catalogo: "entity", rol: "naviera" },
  { campo: "id_coloader", columna: "COLOADER", titulo: "Coloader", catalogo: "entity", rol: "coloader" },
  { campo: "id_vendedor", columna: "VENDEDOR", titulo: "Vendedor", catalogo: "vendedor" },
  { campo: "id_motonave", columna: "MOTONAVE", titulo: "Motonave", catalogo: "motonave" },
  { campo: "id_conditions", columna: "CONDICION_FLETE", titulo: "Condición flete", catalogo: "conditions" },
  { campo: "id_moneda", columna: "MONEDA_FLETE", titulo: "Moneda", catalogo: "coin" },
];

export const COLUMNAS_HOUSE = ["ID", "EXPEDIENTE", "MASTER", "HOUSE", ...CAMPOS_HOUSE.map((c) => c.columna)];

export interface FilaHouse {
  key: number;
  fila: number;
  id: string;
  expediente: string;
  masterExcel: string;
  nroHbl: string;
  medio: string;
  /** Master amarrado: por su EXPEDIENTE (auto) o elegido por el usuario (manual) */
  idMaster: number | null;
  amarre: "auto" | "manual" | null;
  /** Master con el mismo MBL, para sugerirlo en los que no tienen expediente */
  sugerido: number | null;
  celdas: Record<string, CeldaCatalogo>;
  peso: number | null;
  volumen: number | null;
  pesoOriginal: string;
  volumenOriginal: string;
  convertido: boolean;
  fechaEtd: string | null;
  fechaEta: string | null;
  original: Record<string, string>;
}

export interface LecturaHouses {
  filas: FilaHouse[];
  descartadas: { fila: number; id: string; expediente: string; motivo: string }[];
  faltanColumnas: string[];
}

export const opcionesDe = (catalogos: Catalogos, campo: CampoCatalogo): OpcionCatalogo[] => catalogos[campo.catalogo] ?? [];

/** Lee la primera hoja: amarra por EXPEDIENTE = código de ingreso del master; deja fuera lo ya cargado */
export const leerHouses = (rows: unknown[][], catalogos: Catalogos, masters: MasterCarga[], cargados: string[]): LecturaHouses => {
  const inicio = rows.findIndex((r) => r.some((c) => normalizar(aTexto(c)) === "EXPEDIENTE"));
  if (inicio < 0) return { filas: [], descartadas: [], faltanColumnas: ["EXPEDIENTE"] };

  const encabezados = rows[inicio]!.map((c) => aTexto(c).toUpperCase());
  const faltanColumnas = COLUMNAS_HOUSE.filter((c) => !encabezados.includes(c));
  if (faltanColumnas.length) return { filas: [], descartadas: [], faltanColumnas };

  const porIngreso = new Map<string, MasterCarga>();
  const porMbl = new Map<string, MasterCarga>();
  for (const m of masters) {
    if (m.codemasteringreso) porIngreso.set(compacto(m.codemasteringreso), m);
    if (m.nro_mbl && !porMbl.has(compacto(m.nro_mbl))) porMbl.set(compacto(m.nro_mbl), m);
  }
  const yaCargados = new Set(cargados.map((c) => c.trim()));
  const vistos = new Set<string>();

  const cache = new Map<string, Cruce>();
  const cruce = (valor: string, campo: CampoCatalogo, rol?: Rol) => {
    const k = `${campo.catalogo}|${rol ?? ""}|${compacto(valor)}`;
    let c = cache.get(k);
    if (!c) {
      c = cruzar(valor, opcionesDe(catalogos, campo), campo.catalogo, rol);
      cache.set(k, c);
    }
    return c;
  };

  const filas: FilaHouse[] = [];
  const descartadas: LecturaHouses["descartadas"] = [];

  rows.slice(inicio + 1).forEach((row, i) => {
    const fila = inicio + i + 2;
    const original: Record<string, string> = {};
    encabezados.forEach((h, j) => {
      if (h) original[h] = aTexto(row[j]);
    });
    if (!Object.values(original).some((v) => v)) return;
    const celda = (columna: string) => row[encabezados.indexOf(columna)];

    // Excel guarda los ID numéricos como 32775 o 32775.0
    const id = (original.ID ?? "").replace(/\.0+$/, "");
    const expediente = original.EXPEDIENTE ?? "";
    if (!id) {
      descartadas.push({ fila, id, expediente, motivo: "No tiene ID de house." });
      return;
    }
    if (yaCargados.has(id)) {
      descartadas.push({ fila, id, expediente, motivo: "Este house ya se cargó en la sucursal." });
      return;
    }
    if (vistos.has(id)) {
      descartadas.push({ fila, id, expediente, motivo: "El ID se repite en el archivo." });
      return;
    }
    vistos.add(id);

    const medio = original.MEDIO ?? "";
    const celdas: Record<string, CeldaCatalogo> = {};
    for (const campo of CAMPOS_HOUSE) {
      const excel = original[campo.columna] ?? "";
      const rol = campo.campo === "id_transportista" && esAereo(medio) ? "aerolinea" : campo.rol;
      const { seleccion, estado } = cruce(excel, campo, rol);
      celdas[campo.campo] = { excel, seleccion, estado };
    }

    const master = expediente ? porIngreso.get(compacto(expediente)) : undefined;
    const masterExcel = (original.MASTER ?? "").replace(/\.0+$/, "");
    const pesoNum = aNumero(celda("PESO"));
    const volNum = aNumero(celda("VOLUMEN"));
    const peso = pesoKg(pesoNum, original.PESO_UNIDAD ?? "");
    const volumen = volumenM3(volNum, original.VOLUMEN_UNIDAD ?? "");

    filas.push({
      key: filas.length,
      fila,
      id,
      expediente,
      masterExcel,
      nroHbl: original.HOUSE ?? "",
      medio,
      idMaster: master?.id ?? null,
      amarre: master ? "auto" : null,
      sugerido: master ? null : (masterExcel ? porMbl.get(compacto(masterExcel))?.id ?? null : null),
      celdas,
      peso,
      volumen,
      pesoOriginal: original.PESO ?? "",
      volumenOriginal: original.VOLUMEN ?? "",
      convertido: peso !== pesoNum || volumen !== volNum,
      fechaEtd: aFecha(celda("FECHA_SALIDA")),
      fechaEta: aFecha(celda("FECHA_LLEGADA")),
      original: { ...original, __FILA: String(fila) },
    });
  });

  return { filas, descartadas, faltanColumnas: [] };
};

/** Houses sin master que vienen con el mismo EXPEDIENTE (para amarrarlos juntos) */
export const mismoExpediente = (filas: FilaHouse[], fila: FilaHouse): FilaHouse[] =>
  fila.expediente.trim()
    ? filas.filter((f) => f !== fila && f.idMaster === null && compacto(f.expediente) === compacto(fila.expediente))
    : [];

export const amarrar = (filas: FilaHouse[], idMaster: number) => {
  for (const f of filas) {
    f.idMaster = idMaster;
    f.amarre = "manual";
  }
};

export const desamarrar = (fila: FilaHouse) => {
  fila.idMaster = null;
  fila.amarre = null;
};

export interface EnvioHouses {
  nuevos: Nuevo[];
  houses: Record<string, unknown>[];
}

/** Solo se envían los houses amarrados a un master */
export const armarEnvioHouses = (filas: FilaHouse[], archivo: string): EnvioHouses => {
  const { referencia, cerrar } = colectorNuevos();
  const houses = filas
    .filter((f) => f.idMaster !== null)
    .map((f) => {
      const ref = (campo: string) => referencia(CAMPOS_HOUSE.find((c) => c.campo === campo)!, f);
      const transportista = ref("id_transportista");
      const o = f.original;
      return {
        codigo: f.id,
        id_master: { id: f.idMaster },
        nro_hbl: f.nroHbl,
        id_modality: ref("id_modality"),
        id_shipment: ref("id_shipment"),
        id_port_begin: ref("id_port_begin"),
        id_port_end: ref("id_port_end"),
        id_proveedor: ref("id_proveedor"),
        id_consigner: ref("id_consigner"),
        id_consigner_real: ref("id_consigner_real"),
        id_notify: ref("id_notify"),
        id_agent: ref("id_agent"),
        id_naviera: esAereo(f.medio) ? null : transportista,
        id_aerolinea: esAereo(f.medio) ? transportista : null,
        id_coloader: ref("id_coloader"),
        id_vendedor: ref("id_vendedor"),
        id_motonave: ref("id_motonave"),
        id_conditions: ref("id_conditions"),
        id_moneda: ref("id_moneda"),
        nro_viaje: (o.VIAJE ?? "").replace(/\.0+$/, ""),
        bultos: aNumero(o.CANT_BULTOS),
        peso: f.peso,
        volumen: f.volumen,
        monto: aNumero(o.MONTO_FLETE),
        created_at: aFecha(o.FECHA_CREACION),
        datos_ingreso: {
          origen: "carga_masiva_house",
          archivo,
          amarre: f.amarre,
          unidades: { peso: "KG", volumen: "M3", peso_original: f.pesoOriginal, volumen_original: f.volumenOriginal },
          fila: o,
        },
      };
    });
  return { nuevos: cerrar(), houses };
};
