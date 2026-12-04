// Carga masiva de expedientes master: lectura del Excel, cruce con los catálogos de la sucursal y armado del envío.

// "vendedor": personal con usuario del sistema; no se crea desde la carga
export type Catalogo = "entity" | "port" | "motonave" | "shipment" | "modality" | "coin" | "conditions" | "vendedor";
export type Rol = "agent" | "naviera" | "aerolinea" | "coloader" | "cliente" | "operador" | "shipper";

export interface OpcionCatalogo {
  id: number;
  name: string;
  aliases?: string[];
  symbol?: string | null;
  acronym?: string | null;
  tipo?: number | null;
  rol?: string | null;
  personal?: boolean;
  id_transport?: number | null;
  pais?: string | null;
}

export interface Catalogos {
  entity: OpcionCatalogo[];
  port: OpcionCatalogo[];
  motonave: OpcionCatalogo[];
  shipment: OpcionCatalogo[];
  modality: OpcionCatalogo[];
  coin: OpcionCatalogo[];
  conditions: OpcionCatalogo[];
  transport: OpcionCatalogo[];
  vendedor?: OpcionCatalogo[];
}

export interface CampoCatalogo {
  campo: string;
  columna: string;
  titulo: string;
  catalogo: Catalogo;
  rol?: Rol;
}

/** Campos del master que vienen de un catálogo: "Select (BD) | Valor Excel" */
export const CAMPOS_CATALOGO: readonly CampoCatalogo[] = [
  { campo: "id_modality", columna: "SENTIDO", titulo: "Sentido", catalogo: "modality" },
  { campo: "id_shipment", columna: "TIPO_EMBARQUE", titulo: "Tipo de embarque", catalogo: "shipment" },
  { campo: "id_port_begin", columna: "PUERTO_ORIGEN", titulo: "Puerto origen", catalogo: "port" },
  { campo: "id_port_end", columna: "PUERTO_DESCARGA", titulo: "Puerto descarga", catalogo: "port" },
  { campo: "id_agent", columna: "AGENTE_DE_CARGA", titulo: "Agente de carga", catalogo: "entity", rol: "agent" },
  { campo: "id_consigner", columna: "CONSIGNEE_MASTER", titulo: "Consignatario", catalogo: "entity", rol: "cliente" },
  { campo: "id_notify", columna: "NOTIFY_MASTER", titulo: "Notify", catalogo: "entity", rol: "cliente" },
  { campo: "id_transportista", columna: "NAVIERA", titulo: "Naviera / Aerolínea", catalogo: "entity", rol: "naviera" },
  { campo: "id_coloader", columna: "COLOADER", titulo: "Coloader", catalogo: "entity", rol: "coloader" },
  { campo: "id_operador", columna: "OPERADOR", titulo: "Operador", catalogo: "entity", rol: "operador" },
  { campo: "id_motonave", columna: "MOTONAVE", titulo: "Motonave", catalogo: "motonave" },
  { campo: "id_conditions", columna: "CONDICION_FLETE", titulo: "Condición flete", catalogo: "conditions" },
  { campo: "id_moneda", columna: "MONEDA_FLETE", titulo: "Moneda", catalogo: "coin" },
];

export const COLUMNAS_REQUERIDAS = ["EXPEDIENTE", "MASTER", ...CAMPOS_CATALOGO.map((c) => c.columna)];

// Catálogos donde se puede registrar lo que no existe (la condición del flete es fija)
const REGISTRABLES: ReadonlySet<Catalogo> = new Set(["entity", "port", "motonave", "shipment", "modality", "coin"]);
export const esRegistrable = (catalogo: Catalogo) => REGISTRABLES.has(catalogo);

const TRANSPORTE = { MARITIMO: 1, AEREO: 2, TERRESTRE: 3 } as const;
const LIBRA_KG = 0.45359237;
const PIE3_M3 = 0.0283168466;
const CM3_M3 = 0.000001;
const SIMILITUD_MINIMA = 0.8;

/** Valor que se guarda en el select: id existente, "nuevo" (registrar) o null */
export type Seleccion = number | "nuevo" | null;
export type EstadoCelda = "ok" | "sugerido" | "nuevo" | "falta" | "vacio";

export interface CeldaCatalogo {
  excel: string;
  seleccion: Seleccion;
  estado: EstadoCelda;
}

export interface FilaCarga {
  key: number;
  fila: number;
  expediente: string;
  codeMaster: string | null;
  nroMbl: string;
  medio: string;
  grupo: number;
  principal: boolean;
  duplicado: boolean;
  celdas: Record<string, CeldaCatalogo>;
  peso: number | null;
  volumen: number | null;
  pesoOriginal: string;
  volumenOriginal: string;
  convertido: boolean;
  fechaEtd: string | null;
  fechaEta: string | null;
  fechaDisponibilidad: string | null;
  original: Record<string, string>;
}

export interface LecturaExcel {
  filas: FilaCarga[];
  descartadas: { fila: number; expediente: string; motivo: string }[];
  faltanColumnas: string[];
}

// ---------------------------------------------------------------------
// Normalización y parecido
// ---------------------------------------------------------------------
export const normalizar = (valor: string): string =>
  valor
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

export const compacto = (valor: string): string => normalizar(valor).replace(/ /g, "");

const bigramas = (valor: string): Map<string, number> => {
  const out = new Map<string, number>();
  for (let i = 0; i < valor.length - 1; i++) {
    const par = valor.slice(i, i + 2);
    out.set(par, (out.get(par) ?? 0) + 1);
  }
  return out;
};

const diceCompacto = (x: string, bx: Map<string, number>, y: string, by: Map<string, number>): number => {
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  let comunes = 0;
  bx.forEach((n, par) => {
    comunes += Math.min(n, by.get(par) ?? 0);
  });
  return (2 * comunes) / (x.length - 1 + (y.length - 1));
};

/** Coeficiente de Dice sobre bigramas (0..1) */
export const similitud = (a: string, b: string): number => {
  const x = compacto(a);
  const y = compacto(b);
  return diceCompacto(x, bigramas(x), y, bigramas(y));
};

const nombresDe = (opcion: OpcionCatalogo): string[] =>
  [opcion.name, ...(opcion.aliases ?? []), opcion.symbol ?? "", opcion.acronym ?? ""].filter((n) => n && n.trim());

// Índice por catálogo: los nombres se normalizan una sola vez (catálogos de miles de registros)
interface NombreIndexado {
  opcion: OpcionCatalogo;
  compacto: string;
  bigramas: Map<string, number>;
}
interface Indice {
  exactos: Map<string, OpcionCatalogo[]>;
  nombres: NombreIndexado[];
}
const indices = new WeakMap<OpcionCatalogo[], Indice>();

const indiceDe = (opciones: OpcionCatalogo[]): Indice => {
  let indice = indices.get(opciones);
  if (indice) return indice;
  indice = { exactos: new Map(), nombres: [] };
  for (const opcion of opciones) {
    for (const c of new Set(nombresDe(opcion).map(compacto))) {
      if (!c) continue;
      indice.exactos.set(c, [...(indice.exactos.get(c) ?? []), opcion]);
      indice.nombres.push({ opcion, compacto: c, bigramas: bigramas(c) });
    }
  }
  indices.set(opciones, indice);
  return indice;
};

// Rol que cada entidad tiene en BD, para preferir la del tipo correcto cuando hay nombres repetidos
const TIPO_ROL: Record<Rol, number[]> = {
  agent: [1],
  naviera: [2, 21],
  aerolinea: [24, 26, 27],
  coloader: [17],
  shipper: [6],
  cliente: [],
  operador: [],
};

const encajaRol = (opcion: OpcionCatalogo, rol?: Rol): boolean => {
  if (!rol) return false;
  if (rol === "operador") return Boolean(opcion.personal);
  return TIPO_ROL[rol].includes(Number(opcion.tipo));
};

export interface Cruce {
  seleccion: Seleccion;
  estado: EstadoCelda;
}

/** Busca el valor del Excel en el catálogo: igual (ok), parecido (sugerido) o sin equivalente (nuevo / falta) */
export const cruzar = (valor: string, opciones: OpcionCatalogo[], catalogo: Catalogo, rol?: Rol): Cruce => {
  const texto = valor.trim();
  if (!texto) return { seleccion: null, estado: "vacio" };
  const clave = compacto(texto);
  const indice = indiceDe(opciones);

  const iguales = indice.exactos.get(clave) ?? [];
  if (iguales.length) {
    const elegido = iguales.find((o) => encajaRol(o, rol)) ?? iguales[0]!;
    return { seleccion: elegido.id, estado: "ok" };
  }

  // Tipo de embarque "FCL/LCL": se sugiere la primera parte
  const base = catalogo === "shipment" && texto.includes("/") ? texto.split("/")[0]! : null;
  if (base) {
    const porBase = indice.exactos.get(compacto(base))?.[0];
    if (porBase) return { seleccion: porBase.id, estado: "sugerido" };
  }

  const bClave = bigramas(clave);
  let mejor: OpcionCatalogo | null = null;
  let puntaje = 0;
  for (const nombre of indice.nombres) {
    // Cota del coeficiente por largo: si ni con todos los bigramas en común llega al mínimo, se salta
    const a = clave.length - 1;
    const b = nombre.compacto.length - 1;
    if (2 * Math.min(a, b) < SIMILITUD_MINIMA * (a + b)) continue;
    const s = diceCompacto(clave, bClave, nombre.compacto, nombre.bigramas);
    if (s > puntaje || (s === puntaje && mejor && !encajaRol(mejor, rol) && encajaRol(nombre.opcion, rol))) {
      puntaje = s;
      mejor = nombre.opcion;
    }
  }
  if (mejor && puntaje >= SIMILITUD_MINIMA) return { seleccion: mejor.id, estado: "sugerido" };

  return REGISTRABLES.has(catalogo) ? { seleccion: "nuevo", estado: "nuevo" } : { seleccion: null, estado: "falta" };
};

// ---------------------------------------------------------------------
// Celdas del Excel
// ---------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export const aTexto = (celda: unknown): string => {
  if (celda === null || celda === undefined) return "";
  if (celda instanceof Date) return Number.isNaN(celda.getTime()) ? "" : iso(celda.getUTCFullYear(), celda.getUTCMonth() + 1, celda.getUTCDate());
  return String(celda).trim();
};

/** Fecha del Excel (Date, número de serie o "d/m/aaaa") en formato aaaa-mm-dd */
export const aFecha = (celda: unknown): string | null => {
  if (celda === null || celda === undefined || celda === "") return null;
  if (celda instanceof Date) return Number.isNaN(celda.getTime()) ? null : aTexto(celda);
  if (typeof celda === "number" && celda > 0) {
    const fecha = new Date(Date.UTC(1899, 11, 30) + Math.round(celda) * 86400000);
    return iso(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1, fecha.getUTCDate());
  }
  const texto = String(celda).trim();
  const dmy = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    const [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
    const fecha = new Date(Date.UTC(y, m - 1, d));
    return fecha.getUTCDate() === d && fecha.getUTCMonth() === m - 1 ? iso(y, m, d) : null;
  }
  const ymd = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return ymd ? `${ymd[1]}-${ymd[2]}-${ymd[3]}` : null;
};

/** Número del Excel; acepta coma decimal ("45,67") */
export const aNumero = (celda: unknown): number | null => {
  if (celda === null || celda === undefined || celda === "") return null;
  if (typeof celda === "number") return Number.isFinite(celda) ? celda : null;
  let texto = String(celda).trim().replace(/\s/g, "");
  if (texto.includes(",") && texto.includes(".")) texto = texto.replace(/\./g, "");
  texto = texto.replace(",", ".");
  const n = Number(texto);
  return texto && Number.isFinite(n) ? n : null;
};

export const aBooleano = (celda: unknown): boolean => {
  if (typeof celda === "boolean") return celda;
  return ["TRUE", "VERDADERO", "SI", "SÍ", "1"].includes(aTexto(celda).toUpperCase());
};

const redondear = (n: number, decimales = 6) => Math.round(n * 10 ** decimales) / 10 ** decimales;

/** Peso a kilogramos (sistema MKS) */
export const pesoKg = (valor: number | null, unidad: string): number | null => {
  if (valor === null) return null;
  return ["LIBRAS", "LIBRA", "LB", "LBS"].includes(normalizar(unidad)) ? redondear(valor * LIBRA_KG) : valor;
};

/** Volumen a metros cúbicos (sistema MKS) */
export const volumenM3 = (valor: number | null, unidad: string): number | null => {
  if (valor === null) return null;
  const u = normalizar(unidad).replace(/ /g, "");
  if (["FT", "FT3", "PT", "PIES", "PIE", "CFT"].includes(u)) return redondear(valor * PIE3_M3);
  if (["CM", "CM3", "CC"].includes(u)) return redondear(valor * CM3_M3);
  return valor;
};

/** Picv21EM0176 → 2021-00176 (año de 2 dígitos tras el prefijo, número al final) */
export const codigoMaster = (expediente: string): { year: string; nro: number; code: string } | null => {
  const m = expediente.trim().match(/^\D*(\d{2})\D+(\d+)$/);
  if (!m) return null;
  const year = `20${m[1]}`;
  const nro = Number(m[2]);
  return { year, nro, code: `${year}-${String(nro).padStart(5, "0")}` };
};

export const transporteDeMedio = (medio: string): number | null => {
  const m = normalizar(medio);
  if (m === "AEREO") return TRANSPORTE.AEREO;
  if (m === "MARITIMO") return TRANSPORTE.MARITIMO;
  if (m === "TERRESTRE") return TRANSPORTE.TERRESTRE;
  return null;
};

export const esAereo = (medio: string) => transporteDeMedio(medio) === TRANSPORTE.AEREO;

// ---------------------------------------------------------------------
// CSV (Excel guarda "CSV" con coma o con punto y coma según la región)
// ---------------------------------------------------------------------
const separadorCsv = (texto: string): string => {
  const linea = texto.split(/\r?\n/).find((l) => /EXPEDIENTE/i.test(l)) ?? texto.split(/\r?\n/)[0] ?? "";
  return (linea.match(/;/g)?.length ?? 0) > (linea.match(/,/g)?.length ?? 0) ? ";" : ",";
};

/** Filas de un CSV con comillas ("a, b" y "" dentro de comillas) */
export const leerCsv = (contenido: string): string[][] => {
  const texto = contenido.replace(/^﻿/, "");
  const sep = separadorCsv(texto);
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  if (campo || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas;
};

/** Texto del archivo: UTF-8, o Latin-1 si no lo es (CSV guardado desde Excel en Windows) */
export const decodificarCsv = (bytes: ArrayBuffer): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
};

export const esCsv = (nombre: string) => /\.(csv|txt)$/i.test(nombre);

// ---------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------
export const opcionesDe = (catalogos: Catalogos, campo: CampoCatalogo): OpcionCatalogo[] => catalogos[campo.catalogo] ?? [];

export const leerExcel = (rows: unknown[][], catalogos: Catalogos): LecturaExcel => {
  const inicio = rows.findIndex((r) => r.some((c) => normalizar(aTexto(c)) === "EXPEDIENTE"));
  if (inicio < 0) return { filas: [], descartadas: [], faltanColumnas: ["EXPEDIENTE"] };

  const encabezados = rows[inicio]!.map((c) => aTexto(c).toUpperCase());
  const faltanColumnas = COLUMNAS_REQUERIDAS.filter((c) => !encabezados.includes(c));
  if (faltanColumnas.length) return { filas: [], descartadas: [], faltanColumnas };

  const cache = new Map<string, Cruce>();
  const cruceCacheado = (valor: string, campo: CampoCatalogo, rol?: Rol) => {
    const k = `${campo.catalogo}|${rol ?? ""}|${compacto(valor)}`;
    let c = cache.get(k);
    if (!c) {
      c = cruzar(valor, opcionesDe(catalogos, campo), campo.catalogo, rol);
      cache.set(k, c);
    }
    return c;
  };

  const filas: FilaCarga[] = [];
  const descartadas: LecturaExcel["descartadas"] = [];

  rows.slice(inicio + 1).forEach((row, i) => {
    const fila = inicio + i + 2;
    const original: Record<string, string> = {};
    encabezados.forEach((h, j) => {
      if (h) original[h] = aTexto(row[j]);
    });
    const celda = (columna: string) => row[encabezados.indexOf(columna)];
    if (!Object.values(original).some((v) => v)) return;

    const expediente = original.EXPEDIENTE ?? "";
    const codigo = codigoMaster(expediente);
    if (!codigo) {
      descartadas.push({ fila, expediente, motivo: expediente ? "El expediente no tiene año y número (ej. Picv21EM0176)." : "No tiene expediente." });
      return;
    }

    const medio = original.MEDIO ?? "";
    const celdas: Record<string, CeldaCatalogo> = {};
    for (const campo of CAMPOS_CATALOGO) {
      const excel = original[campo.columna] ?? "";
      const rol = campo.campo === "id_transportista" && esAereo(medio) ? "aerolinea" : campo.rol;
      const { seleccion, estado } = cruceCacheado(excel, campo, rol);
      celdas[campo.campo] = { excel, seleccion, estado };
    }

    const pesoOriginal = original.PESO ?? "";
    const volumenOriginal = original.VOLUMEN ?? "";
    const peso = pesoKg(aNumero(celda("PESO")), original.PESO_UNIDAD ?? "");
    const volumen = volumenM3(aNumero(celda("VOLUMEN")), original.VOLUMEN_UNIDAD ?? "");

    filas.push({
      key: filas.length,
      fila,
      expediente,
      codeMaster: codigo.code,
      nroMbl: original.MASTER ?? "",
      medio,
      grupo: 0,
      principal: true,
      duplicado: false,
      celdas,
      peso,
      volumen,
      pesoOriginal,
      volumenOriginal,
      convertido: peso !== aNumero(celda("PESO")) || volumen !== aNumero(celda("VOLUMEN")),
      fechaEtd: aFecha(celda("FECHA_SALIDA")),
      fechaEta: aFecha(celda("FECHA_LLEGADA")),
      fechaDisponibilidad: aFecha(celda("FECHA_DISPONIBILIDAD_ALMACEN")),
      original: { ...original, __FILA: String(fila) },
    });
  });

  // Duplicados: mismo año y número de expediente; ninguna de sus filas se carga
  const grupos = new Map<string, FilaCarga[]>();
  filas.forEach((f) => {
    const k = f.codeMaster!;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  });
  let grupo = 0;
  grupos.forEach((lista) => {
    if (lista.length < 2) return;
    grupo += 1;
    lista.forEach((f, i) => {
      f.duplicado = true;
      f.grupo = grupo;
      f.principal = i === 0;
    });
  });

  return { filas, descartadas, faltanColumnas: [] };
};

/** Filas con el mismo Valor Excel en ese campo (para "¿Desea cambiar todos…?") */
type ConCeldas = { celdas: Record<string, CeldaCatalogo> };

export const mismasFilas = <T extends ConCeldas>(filas: T[], campo: string, excel: string): T[] => {
  const clave = compacto(excel);
  return filas.filter((f) => compacto(f.celdas[campo]?.excel ?? "") === clave);
};

export const aplicarSeleccion = <T extends ConCeldas>(filas: T[], campo: string, seleccion: Seleccion, opciones: OpcionCatalogo[]) => {
  for (const f of filas) {
    const celda = f.celdas[campo];
    if (!celda) continue;
    celda.seleccion = seleccion;
    celda.estado = estadoDe(seleccion, celda.excel, opciones);
  }
};

/** Estado tras una elección del usuario: lo que elige a mano ya está revisado, no queda como "parecido" */
export const estadoDe = (seleccion: Seleccion, excel: string, opciones: OpcionCatalogo[]): EstadoCelda => {
  if (seleccion === "nuevo") return "nuevo";
  if (seleccion === null) return excel.trim() ? "falta" : "vacio";
  return opciones.some((o) => o.id === seleccion) ? "ok" : "falta";
};

// ---------------------------------------------------------------------
// Envío
// ---------------------------------------------------------------------
export interface Nuevo {
  catalogo: Exclude<Catalogo, "conditions">;
  name: string;
  roles?: Rol[];
  id_transport?: number | null;
  symbol?: string;
  acronym?: string;
}

export type Referencia = { id: number } | { nuevo: number } | null;

export interface Envio {
  nuevos: Nuevo[];
  expedientes: Record<string, unknown>[];
}

const monedaNueva = (name: string): Pick<Nuevo, "symbol" | "acronym"> => {
  const entre = name.match(/\(([^)]+)\)/)?.[1]?.trim();
  const codigo = entre ?? normalizar(name).split(" ")[0] ?? name;
  return { symbol: codigo, acronym: codigo };
};

/** Junta los datos que no existen (uno por catálogo y nombre, con sus roles) y devuelve la referencia de cada celda */
export const colectorNuevos = () => {
  const nuevos: Nuevo[] = [];
  const indice = new Map<string, number>();
  const medios = new Map<number, Map<number, number>>();

  const referencia = (campo: CampoCatalogo, fila: Pick<FilaCarga, "celdas" | "medio">): Referencia => {
    const celda = fila.celdas[campo.campo];
    if (!celda || celda.seleccion === null) return null;
    if (celda.seleccion !== "nuevo") return { id: celda.seleccion };
    if (!celda.excel.trim()) return null;

    const catalogo = campo.catalogo as Nuevo["catalogo"];
    const rol: Rol | undefined = campo.campo === "id_transportista" ? (esAereo(fila.medio) ? "aerolinea" : "naviera") : campo.rol;
    const k = `${catalogo}|${compacto(celda.excel)}`;
    let i = indice.get(k);
    if (i === undefined) {
      i = nuevos.length;
      indice.set(k, i);
      nuevos.push({
        catalogo,
        name: celda.excel.trim(),
        ...(catalogo === "entity" ? { roles: [] } : {}),
        ...(catalogo === "coin" ? monedaNueva(celda.excel) : {}),
      });
    }
    const nuevo = nuevos[i]!;
    if (rol && nuevo.roles && !nuevo.roles.includes(rol)) nuevo.roles.push(rol);
    const transporte = transporteDeMedio(fila.medio);
    if ((catalogo === "port" || catalogo === "shipment") && transporte) {
      const votos = medios.get(i) ?? new Map<number, number>();
      votos.set(transporte, (votos.get(transporte) ?? 0) + 1);
      medios.set(i, votos);
    }
    return { nuevo: i };
  };

  // El transporte de un puerto o tipo de embarque nuevo es el medio más usado en sus filas
  const cerrar = (): Nuevo[] => {
    medios.forEach((votos, i) => {
      const [masVotado] = [...votos.entries()].sort((a, b) => b[1] - a[1]);
      nuevos[i]!.id_transport = masVotado?.[0] ?? null;
    });
    return nuevos;
  };

  return { referencia, cerrar };
};

/** Arma el envío solo con los expedientes que vienen una vez: los repetidos en el archivo no se cargan */
export const armarEnvio = (filas: FilaCarga[], archivo: string): Envio => {
  const { referencia, cerrar } = colectorNuevos();

  const porCodigo = new Map<string, FilaCarga[]>();
  filas.forEach((f) => porCodigo.set(f.codeMaster!, [...(porCodigo.get(f.codeMaster!) ?? []), f]));
  const unicos = [...porCodigo.values()].filter((grupo) => grupo.length === 1);

  const expedientes = unicos.map((grupo) => {
    const f = grupo[0]!;
    const ref = (campo: string) => referencia(CAMPOS_CATALOGO.find((c) => c.campo === campo)!, f);
    const transportista = ref("id_transportista");
    const o = f.original;
    return {
      codigo: f.expediente,
      nro_mbl: f.nroMbl,
      id_modality: ref("id_modality"),
      id_shipment: ref("id_shipment"),
      id_port_begin: ref("id_port_begin"),
      id_port_end: ref("id_port_end"),
      id_agent: ref("id_agent"),
      id_consigner: ref("id_consigner"),
      id_notify: ref("id_notify"),
      id_naviera: esAereo(f.medio) ? null : transportista,
      id_aerolinea: esAereo(f.medio) ? transportista : null,
      id_coloader: ref("id_coloader"),
      id_operador: ref("id_operador"),
      id_motonave: ref("id_motonave"),
      id_conditions: ref("id_conditions"),
      id_moneda: ref("id_moneda"),
      nro_viaje: o.VIAJE ?? "",
      bultos: aNumero(o.CANT_BULTOS),
      peso: f.peso,
      volumen: f.volumen,
      monto: aNumero(o.MONTO_FLETE),
      fecha_etd: f.fechaEtd,
      fecha_eta: f.fechaEta,
      fecha_disponibilidad: f.fechaDisponibilidad,
      salidaflag: aBooleano(o.CONF_FECHA_SALIDA),
      llegadaflag: aBooleano(o.CONF_FECHA_LLEGADA),
      disponibilidadflag: aBooleano(o.CONF_FECHA_DISPONIBILIDAD_ALMACEN),
      dias_sobreestadia: aNumero(o.DIAS_LIBRES_RETENCION),
      almacen_recepcion: o.ALMACEN ?? "",
      statuslock: aBooleano(o.CERRADO_OPERACIONES),
      statuslockadm: aBooleano(o.CERRADO_ADMINISTRACION),
      fecha_cierre: aFecha(o.FECHA_FINIQUITO),
      created_at: aFecha(o.FECHA_CREACION),
      datos_ingreso: {
        origen: "carga_masiva_master",
        archivo,
        unidades: { peso: "KG", volumen: "M3", peso_original: f.pesoOriginal, volumen_original: f.volumenOriginal },
        filas: grupo.map((g) => g.original),
      },
    };
  });

  return { nuevos: cerrar(), expedientes };
};
