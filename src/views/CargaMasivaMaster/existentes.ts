// Antes de cargar: si la sucursal ya tiene masters o houses, se pregunta si se eliminan en cascada.
// No se puede eliminar si hay movimientos de dinero; para eliminar se pide la clave de un administrador.
import Swal from "sweetalert2";
import { request } from "@/utils/request";
import { askAdminCredentials, PERMISOS_AUTORIZA } from "@/utils/adminCredentials";

export type Alcance = "master" | "house";

interface Existentes {
  masters: number;
  houses: number;
  movimientos: Record<string, number>;
  movimientos_houses: Record<string, number>;
}

/** "continuar": se puede cargar; "bloqueada": la sucursal tiene datos y no se eliminaron */
export type Resultado = "continuar" | "bloqueada";

const URL = import.meta.env.VITE_URL_MAIN;
const ROJO = "#C5221F";

const escaparHtml = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const listaMovimientos = (movimientos: Record<string, number>) =>
  Object.entries(movimientos)
    .map(([tipo, n]) => `<li>${escaparHtml(tipo)}: <b>${n}</b></li>`)
    .join("");

const cantidad = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Revisa lo que ya tiene la sucursal y, si el usuario lo confirma con clave de administrador, lo elimina */
export async function revisarExistentes(
  alcance: Alcance,
  idSucursal: number,
  nombreSucursal: string,
  aviso: (texto: string | null) => void,
): Promise<Resultado> {
  const ruta = alcance === "master" ? "carga_masiva_master" : "carga_masiva_house";
  aviso(`Revisando si ${nombreSucursal} ya tiene expedientes y houses…`);
  const res = await request<Existentes>({ method: "get", url: `${URL}${ruta}/existentes`, params: { id_branch: idSucursal } });
  aviso(null);
  if (!res.estadoflag || !res.data[0]) {
    await Swal.fire({ icon: "warning", text: res.mensaje });
    return "bloqueada";
  }

  const { masters, houses, movimientos, movimientos_houses } = res.data[0];
  const empresa = escaparHtml(nombreSucursal);
  const tieneDatos = alcance === "master" ? masters > 0 || houses > 0 : houses > 0;
  if (!tieneDatos) return "continuar";

  const dinero = alcance === "master" ? movimientos : movimientos_houses;
  const queTiene =
    alcance === "master"
      ? `${cantidad(masters, "expediente", "expedientes")} y ${cantidad(houses, "house", "houses")}`
      : cantidad(houses, "house", "houses");

  // Con movimientos de dinero no se elimina nada
  if (Object.keys(dinero).length) {
    await Swal.fire({
      icon: "error",
      title: "No se pueden eliminar los datos de la sucursal",
      html: `<p><b>${empresa}</b> ya tiene ${queTiene} con movimientos de dinero:</p>
        <ul style="text-align:left;display:inline-block;margin:8px 0">${listaMovimientos(dinero)}</ul>
        <p>${alcance === "master" ? "Por eso no se puede hacer la carga masiva de expedientes en esta sucursal." : "Puedes cargar los houses nuevos igual; los existentes se mantienen."}</p>`,
      confirmButtonText: "Entendido",
    });
    return alcance === "master" ? "bloqueada" : "continuar";
  }

  const { isConfirmed, isDenied } = await Swal.fire({
    icon: "warning",
    title: `${nombreSucursal} ya tiene datos`,
    html: `<p><b>${empresa}</b> ya tiene ${queTiene}.</p>
      <p>${alcance === "master" ? "Para cargar los expedientes hay que eliminarlos todos." : "Puedes eliminarlos antes de cargar o mantenerlos y cargar los nuevos."}</p>
      <p style="color:${ROJO}"><b>Se borrarán en cascada</b> con todo lo que depende de ellos
      (${alcance === "master" ? "houses, " : ""}controles de gastos, seguimiento, contenedores y comentarios). No se puede deshacer.</p>`,
    showCancelButton: true,
    showDenyButton: alcance === "house",
    confirmButtonText: alcance === "master" ? "Sí, eliminar todo" : `Eliminar los ${houses} houses`,
    denyButtonText: "Mantenerlos y continuar",
    cancelButtonText: alcance === "master" ? "No, no cargar" : "Cancelar",
    confirmButtonColor: ROJO,
    denyButtonColor: "#1967D2",
    allowOutsideClick: false,
    focusCancel: true,
  });
  if (isDenied) return "continuar";
  if (!isConfirmed) return "bloqueada";

  const admin = await askAdminCredentials(
    `Para eliminar ${queTiene} de ${empresa}, escribe el usuario y la clave de un administrador.`,
    PERMISOS_AUTORIZA.cargaMasivaEliminar,
  );
  if (!admin) return "bloqueada";

  aviso(`Eliminando ${queTiene} de ${nombreSucursal} y todo lo que depende de ellos. Puede tardar; no cierres esta pantalla.`);
  const borrado = await request({
    method: "delete",
    url: `${URL}${ruta}/existentes`,
    data: { id_branch: idSucursal, autorizacion: admin },
    headers: { "Content-Type": "application/json" },
  });
  aviso(null);
  await Swal.fire({ icon: borrado.estadoflag ? "success" : "error", text: borrado.mensaje });
  return borrado.estadoflag ? "continuar" : "bloqueada";
}
