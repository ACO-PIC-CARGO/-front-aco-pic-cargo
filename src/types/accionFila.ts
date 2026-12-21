// Una acción del botón "Acciones" de una fila (AccionesMenu)
export interface AccionFila {
  titulo: string;
  detalle: string;
  icono: string;
  color: "azul" | "rojo" | "naranja" | "morado";
  deshabilitado?: boolean;
  ayuda?: string;
  /** también en modo solo lectura */
  soloVer?: boolean;
  accion: () => void;
}
