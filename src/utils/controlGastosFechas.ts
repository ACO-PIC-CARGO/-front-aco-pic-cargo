import moment from "moment";
import type { FiltroControlGastosRaiz } from "@/types/app";

type Fechas = Pick<
  FiltroControlGastosRaiz,
  | "fechadisponibilidaddesde"
  | "fechadisponibilidadhasta"
  | "fechaetddesde"
  | "fechaetdhasta"
  | "fechaetadesde"
  | "fechaetahasta"
  | "fechalibrealmacenajedesde"
  | "fechalibrealmacenajehasta"
>;

// Los rangos de fecha del listado de Control de Gastos (mismo orden que el panel Filtrar).
export const RANGOS_CONTROL_GASTOS = [
  { nombre: "Fecha Disponibilidad", desde: "fechadisponibilidaddesde", hasta: "fechadisponibilidadhasta" },
  { nombre: "Fecha ETD", desde: "fechaetddesde", hasta: "fechaetdhasta" },
  { nombre: "Fecha ETA", desde: "fechaetadesde", hasta: "fechaetahasta" },
  { nombre: "Fecha Libre de Almacenaje", desde: "fechalibrealmacenajedesde", hasta: "fechalibrealmacenajehasta" },
] as const satisfies readonly { nombre: string; desde: keyof Fechas; hasta: keyof Fechas }[];

// Por defecto: disponibilidad de 3 años (año pasado, actual y siguiente); el resto sin límite.
export const fechasPorDefecto = (): Fechas => {
  const desde = moment().subtract(1, "year").startOf("year").format("YYYY-MM-DD");
  const hasta = moment().add(1, "year").endOf("year").format("YYYY-MM-DD");
  return {
    fechadisponibilidaddesde: desde,
    fechadisponibilidadhasta: hasta,
    fechaetddesde: null,
    fechaetdhasta: null,
    fechaetadesde: null,
    fechaetahasta: null,
    fechalibrealmacenajedesde: null,
    fechalibrealmacenajehasta: null,
  };
};
