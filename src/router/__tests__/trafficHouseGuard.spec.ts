import { beforeEach, describe, expect, test, vi } from "vitest";
import type { RouteLocationNormalized } from "vue-router";
import trafficHouseGuard from "@/router/trafficHouseGuard";
import type { HouseDetalle } from "@/types/operaciones";

const housesStore = vi.hoisted(() => ({ house: {} as HouseDetalle, verHouse: vi.fn() }));
let houseOnServer: HouseDetalle = {};

const appStore = vi.hoisted(() => ({ spiner: false }));
vi.mock("@/stores/houses", () => ({ useHousesStore: () => housesStore }));
vi.mock("@/stores/app", () => ({ useAppStore: () => appStore }));

const route = (name: string, id = "4613") => ({ name, params: { id } }) as unknown as RouteLocationNormalized;

describe("trafficHouseGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    housesStore.house = {};
    housesStore.verHouse.mockImplementation(async () => {
      housesStore.house = houseOnServer;
    });
  });

  test.each(["controlHouseVer", "controlHouseEditar", "controlHouseId"])(
    "%s sends a house still in Tráfico, which has no master, back to the house list",
    async (screen) => {
      houseOnServer = { id: 4613 };

      expect(await trafficHouseGuard(route(screen))).toEqual({ name: "listHouse" });
    },
  );

  test("a house with its master opens from House", async () => {
    houseOnServer = { id: 4500, id_master: 812 };

    expect(await trafficHouseGuard(route("controlHouseEditar", "4500"))).toBeUndefined();
  });

  test("the Tráfico screens open the house without asking for it", async () => {
    expect(await trafficHouseGuard(route("trafficEditar"))).toBeUndefined();
    expect(housesStore.verHouse).not.toHaveBeenCalled();
  });

  test("a house that is not found is left to the screen, which says so", async () => {
    houseOnServer = {};

    expect(await trafficHouseGuard(route("controlHouseVer", "999999"))).toBeUndefined();
  });

  test("from a master the house opens right away, without asking for it first", async () => {
    expect(await trafficHouseGuard(route("controlHouseEditar"), route("controlMasterEditar", "3324"))).toBeUndefined();
    expect(await trafficHouseGuard(route("controlHouseVer"), route("controlMasterVer", "3324"))).toBeUndefined();
    expect(housesStore.verHouse).not.toHaveBeenCalled();
  });

  test("while it asks for the house the loading notice shows, and it goes away after", async () => {
    houseOnServer = { id: 4500, id_master: 812 };
    let loadingWhileAsking = false;
    housesStore.verHouse.mockImplementationOnce(async () => {
      loadingWhileAsking = appStore.spiner;
      housesStore.house = houseOnServer;
    });

    await trafficHouseGuard(route("controlHouseEditar", "4500"), route("listHouse"));

    expect(loadingWhileAsking).toBe(true);
    expect(appStore.spiner).toBe(false);
  });
});
