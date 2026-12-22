import type { RolProveedor } from "@/types/entidades";

// Tipos de proveedor (Table_Role_LISTAR) que se reconocen por su código, no por el nombre que se puede editar.
export const CODIGO_SHIPPER = 9006;

/** El tipo elegido es Shipper (código 9006): debe indicar los productos que vende. */
export function esShipper(roles: RolProveedor[], idTipoProveedor: number | string | null | undefined): boolean {
  return roles.some((rol) => rol.id == idTipoProveedor && Number(rol.code) === CODIGO_SHIPPER);
}
