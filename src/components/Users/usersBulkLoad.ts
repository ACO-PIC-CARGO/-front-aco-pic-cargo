import type { SheetData } from "read-excel-file/browser";

export const COLUMNAS = [
  { key: "tipo_documento", titulo: "Tipo de documento" },
  { key: "documento", titulo: "Documento" },
  { key: "nombres", titulo: "Nombres" },
  { key: "apellido_paterno", titulo: "Apellido paterno" },
  { key: "apellido_materno", titulo: "Apellido materno" },
  { key: "correo", titulo: "Correo" },
  { key: "telefono", titulo: "Teléfono" },
  { key: "fecha_nacimiento", titulo: "Fecha de nacimiento" },
  { key: "sexo", titulo: "Sexo" },
  { key: "pais", titulo: "País" },
  { key: "direccion", titulo: "Dirección" },
  { key: "rol", titulo: "Rol" },
  { key: "rol_2", titulo: "Rol 2" },
  { key: "rol_3", titulo: "Rol 3" },
  { key: "departamento", titulo: "Departamento" },
  { key: "clave", titulo: "Clave" },
] as const;

export type CampoUsuario = (typeof COLUMNAS)[number]["key"];

export interface FilaUsuario {
  fila: number;
  valores: Record<CampoUsuario, string>;
  errores: Partial<Record<CampoUsuario, string>>;
  avisos: string[];
}
export interface ResultadoUsuario {
  fila: number;
  registrado: boolean;
  correo_enviado: boolean;
  detalle: string;
}

export const conError = ({ errores }: FilaUsuario) => Object.keys(errores).length > 0;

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
