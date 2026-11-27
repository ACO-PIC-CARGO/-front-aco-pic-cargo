import { defineStore } from "pinia";
import { ref } from "vue";
import { costPayload } from "@/components/Configuracion/Aduanas/aduanaCostRules";
import { taxPayload } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import type {
  AduanaCostForm,
  AduanaMultiplierCode,
  AduanaPredefinedCost,
  AduanaRegime,
  AduanaRegimeForm,
  AduanaService,
  AduanaServiceForm,
  AduanaTax,
  AduanaTaxForm,
} from "@/types/aduanaCatalog";
import type { AduanaNote, AduanaNoteForm, Id } from "@/types/aduanaQuote";
import { request } from "@/utils/request";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

const saveTo = (path: string, id: number | string | null, data: object) =>
  id
    ? request({ method: "put", url: url(`${path}/${id}`), headers: JSON_HEADERS, data })
    : request({ method: "post", url: url(path), headers: JSON_HEADERS, data });

export const useAduanaCatalogStore = defineStore("aduanaCatalog", () => {
  const services = ref<AduanaService[]>([]);
  const regimes = ref<AduanaRegime[]>([]);
  const costs = ref<AduanaPredefinedCost[]>([]);
  const multiplierCodes = ref<AduanaMultiplierCode[]>([]);
  const taxes = ref<AduanaTax[]>([]);
  const notes = ref<AduanaNote[]>([]);

  async function loadServices() {
    const answer = await request<AduanaService>({ method: "get", url: url("aduana_catalog_services"), headers: JSON_HEADERS });
    services.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadRegimes() {
    const answer = await request<AduanaRegime>({ method: "get", url: url("aduana_catalog_regimes"), headers: JSON_HEADERS });
    regimes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadCosts() {
    const answer = await request<AduanaPredefinedCost>({
      method: "get",
      url: url("aduana_predefined_costs"),
      headers: JSON_HEADERS,
    });
    costs.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadMultiplierCodes(shipmentId: number | null) {
    const answer = await request<AduanaMultiplierCode>({
      method: "get",
      url: url("aduana_multiplier_codes"),
      headers: JSON_HEADERS,
      params: { shipment_id: shipmentId ?? undefined },
    });
    multiplierCodes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveService = (form: AduanaServiceForm) =>
    saveTo("aduana_catalog_services", form.id, { name: form.name, position: Number(form.position ?? 0), active: form.active });
  const removeService = (id: number) =>
    request({ method: "delete", url: url(`aduana_catalog_services/${id}`), headers: JSON_HEADERS });

  const saveRegime = (form: AduanaRegimeForm) =>
    saveTo("aduana_catalog_regimes", form.id, { name: form.name, is_default: form.is_default, active: form.active });
  const removeRegime = (id: number) => request({ method: "delete", url: url(`aduana_catalog_regimes/${id}`), headers: JSON_HEADERS });

  async function loadTaxes() {
    const answer = await request<AduanaTax>({ method: "get", url: url("aduana_taxes"), headers: JSON_HEADERS });
    taxes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveTax = (form: AduanaTaxForm) => saveTo("aduana_taxes", form.id, taxPayload(form));
  const removeTax = (id: number | string) =>
    request({ method: "delete", url: url(`aduana_taxes/${id}`), headers: JSON_HEADERS });

  const saveCost = (form: AduanaCostForm) => saveTo("aduana_predefined_costs", form.id, costPayload(form));

  async function loadNotes() {
    const answer = await request<AduanaNote>({ method: "get", url: url("aduana_catalog_notes"), headers: JSON_HEADERS });
    notes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveNote = (form: AduanaNoteForm) =>
    saveTo("aduana_catalog_notes", form.id, {
      kind: form.kind,
      text: form.text,
      position: Number(form.position ?? 0),
      active: form.active,
    });
  const removeNote = (id: Id) => request({ method: "delete", url: url(`aduana_catalog_notes/${id}`), headers: JSON_HEADERS });

  return {
    notes,
    loadNotes,
    saveNote,
    removeNote,
    services,
    regimes,
    costs,
    multiplierCodes,
    taxes,
    loadTaxes,
    saveTax,
    removeTax,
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
