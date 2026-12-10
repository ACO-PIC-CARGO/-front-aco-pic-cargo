import axios from "@/api/http";
import type { ApiResponse } from "@/types/api";
import type { SucursalSesion, UsuarioSesion } from "@/types/sesion";

const CAMPOS_FLETE = [
  "vigencia",
  "dias_restantes",
  "tienefleteactivo",
  "vigencia_grupal",
  "dias_restantes_grupal",
  "tienefletegrupalactivo",
] as const;

const leer = <Row>(key: string): Row[] | null => JSON.parse(sessionStorage.getItem(key) as string) as Row[] | null;

// La sucursal guardada en la sesión es la del día en que se inició sesión; con la sesión persistente
// su vigencia de flete queda vieja. Se pide la actual al servidor y se guarda; si falla, queda la guardada.
export async function sucursalConVigenciaActual(): Promise<SucursalSesion | undefined> {
  const branches = leer<SucursalSesion>("dataBranch");
  const branch = branches?.[0];
  const idUser = leer<UsuarioSesion>("dataUser")?.[0]?.id_user;
  if (!branches || !branch || !idUser) return branch;
  try {
    const response = await axios<ApiResponse<SucursalSesion[]>>({
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "CargarBranch/" + idUser,
    });
    const actual = response?.data?.data?.find((b) => b.id === branch.id);
    if (!actual) return branch;
    const merged = { ...branch };
    for (const campo of CAMPOS_FLETE) (merged as Record<string, unknown>)[campo] = actual[campo];
    branches[0] = merged;
    for (const storage of [sessionStorage, localStorage]) storage.setItem("dataBranch", JSON.stringify(branches));
    return merged;
  } catch (error) {
    console.error("No se pudo consultar la vigencia del flete:", error);
    return branch;
  }
}
