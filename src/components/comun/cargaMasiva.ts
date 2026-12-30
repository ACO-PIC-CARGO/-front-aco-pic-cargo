import type { SheetData } from "read-excel-file/browser";

// Lo común a las cargas masivas por Excel (usuarios, clientes y proveedores); la pantalla es CargaMasivaExcel.vue.

export interface ColumnaCarga {
  key: string;
  titulo: string;
}
export interface FilaCarga {
  fila: number;
  valores: Record<string, string>;
  errores: Record<string, string>;
  avisos: string[];
}
export interface ResultadoCarga {
  fila: number;
  registrado: boolean;
  /** Solo en usuarios: si le llegó el correo con su clave. */
  correo_enviado?: boolean;
  detalle: string;
}

export interface ConfigCarga {
  /** Endpoint: `${url}/plantilla`, `${url}/validar` y `${url}`. */
  url: string;
  uno: string;
  varios: string;
  /** Nombre del archivo que se descarga. */
  formato: string;
  /** Ruta del listado al que se vuelve. */
  listado: string;
  columnas: readonly ColumnaCarga[];
  /** Columna con la que se reconoce la fila en el resultado. */
  identifica: ColumnaCarga;
  /** Filas por llamada al registrar (el servidor acepta hasta 25). */
  porEnvio?: number;
  /** Columna que se puede corregir en la tabla; identifica a la ficha, así que no se repite entre filas. */
  corregible?: string;
  /** Columnas que se corrigen escogiendo de la lista que manda el servidor en `listas`. */
  escogibles?: string[];
  /** Qué se puede corregir en la tabla, para explicarlo en pantalla. */
  ayudaCorregir?: string;
  leyendo: string;
  confirmar: string;
  /** Texto de la celda cuando no se muestra tal cual (p. ej. la clave). */
  textoCelda?: (campo: string, valor: string) => string | null;
}

export const conError = ({ errores }: FilaCarga) => Object.keys(errores).length > 0;

/** Cómo compara el servidor los documentos: sin guiones, espacios ni mayúsculas. */
export const claveDocumento = (valor = "") => valor.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Celdas a texto para enviarlas: read-excel-file entrega las fechas en UTC. */
export const matrizDeTexto = (hoja: SheetData): string[][] =>
  hoja.map((fila) =>
    fila.map((celda) => {
      if (celda === null || celda === undefined) return "";
      return celda instanceof Date ? celda.toISOString().slice(0, 10) : String(celda);
    }),
  );

export function enGrupos<T>(lista: T[], tamano: number): T[][] {
  return Array.from({ length: Math.ceil(lista.length / tamano) }, (_, i) => lista.slice(i * tamano, (i + 1) * tamano));
}
