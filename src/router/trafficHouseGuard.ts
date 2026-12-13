import type { NavigationGuardReturn, RouteLocationNormalized } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useHousesStore } from "@/stores/houses";

const HOUSE_SCREENS = ["controlHouseVer", "controlHouseEditar", "controlHouseId"];
// Desde un master el house ya está en un master: se entra al instante, sin consultar antes.
const MASTER_SCREENS = ["controlMasterEditar", "controlMasterVer"];

// Un house aún en Tráfico (sin master) se devuelve al listado de House. La consulta muestra el aviso de carga
// para que el cambio de pantalla no parezca trabado.
export default async function trafficHouseGuard(
  to: RouteLocationNormalized,
  from?: RouteLocationNormalized,
): Promise<NavigationGuardReturn> {
  if (!HOUSE_SCREENS.includes(String(to.name))) return;
  if (MASTER_SCREENS.includes(String(from?.name))) return;

  const appStore = useAppStore();
  const housesStore = useHousesStore();
  appStore.spiner = true;
  try {
    await housesStore.verHouse({ id: Number(to.params.id) });
  } finally {
    appStore.spiner = false;
  }
  const house = housesStore.house;
  if (house.id && !house.id_master) return { name: "listHouse" };
}
