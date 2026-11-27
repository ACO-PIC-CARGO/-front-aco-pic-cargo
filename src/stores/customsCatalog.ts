import { defineStore } from "pinia";
import { ref } from "vue";
import { costPayload } from "@/components/Configuracion/Aduanas/customsCostRules";
import type {
  CustomsCostForm,
  CustomsMultiplierCode,
  CustomsPredefinedCost,
  CustomsRegime,
  CustomsRegimeForm,
  CustomsService,
  CustomsServiceForm,
} from "@/types/customsCatalog";
import { request } from "@/utils/request";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

const saveTo = (path: string, id: number | null, data: object) =>
  id
    ? request({ method: "put", url: url(`${path}/${id}`), headers: JSON_HEADERS, data })
    : request({ method: "post", url: url(path), headers: JSON_HEADERS, data });

export const useCustomsCatalogStore = defineStore("customsCatalog", () => {
  const services = ref<CustomsService[]>([]);
  const regimes = ref<CustomsRegime[]>([]);
  const costs = ref<CustomsPredefinedCost[]>([]);
  const multiplierCodes = ref<CustomsMultiplierCode[]>([]);

  async function loadServices() {
    const answer = await request<CustomsService>({ method: "get", url: url("customs_services"), headers: JSON_HEADERS });
    services.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadRegimes() {
    const answer = await request<CustomsRegime>({ method: "get", url: url("customs_regimes"), headers: JSON_HEADERS });
    regimes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadCosts() {
    const answer = await request<CustomsPredefinedCost>({
      method: "get",
      url: url("customs_predefined_costs"),
      headers: JSON_HEADERS,
    });
    costs.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadMultiplierCodes(shipmentId: number | null) {
    const answer = await request<CustomsMultiplierCode>({
      method: "get",
      url: url("customs_multiplier_codes"),
      headers: JSON_HEADERS,
      params: { shipment_id: shipmentId ?? undefined },
    });
    multiplierCodes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveService = (form: CustomsServiceForm) =>
    saveTo("customs_services", form.id, { name: form.name, position: Number(form.position ?? 0), active: form.active });
  const removeService = (id: number) =>
    request({ method: "delete", url: url(`customs_services/${id}`), headers: JSON_HEADERS });

  const saveRegime = (form: CustomsRegimeForm) =>
    saveTo("customs_regimes", form.id, { name: form.name, is_default: form.is_default, active: form.active });
  const removeRegime = (id: number) => request({ method: "delete", url: url(`customs_regimes/${id}`), headers: JSON_HEADERS });

  const saveCost = (form: CustomsCostForm) => saveTo("customs_predefined_costs", form.id, costPayload(form));

  return {
    services,
    regimes,
    costs,
    multiplierCodes,
    loadServices,
    loadRegimes,
    loadCosts,
    loadMultiplierCodes,
    saveService,
    removeService,
    saveRegime,
    removeRegime,
    saveCost,
  };
});
