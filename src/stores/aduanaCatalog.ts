import { defineStore } from "pinia";
import { ref } from "vue";
import { costsPayload } from "@/components/Configuracion/Aduanas/aduanaCostRules";
import { taxPayload } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import type {
  AduanaCostForm,
  AduanaCostIncoterm,
  AduanaCostMultiplier,
  AduanaCostRoute,
  AduanaPredefinedCost,
  AduanaRegime,
  AduanaRegimeForm,
  AduanaService,
  AduanaServiceForm,
  AduanaSubtype,
  AduanaSubtypeConcept,
  AduanaSubtypeConceptForm,
  AduanaSubtypeForm,
  AduanaSubtypeSection,
  AduanaSubtypeSectionForm,
  AduanaTax,
  AduanaTaxForm,
} from "@/types/aduanaCatalog";
import type { AduanaNote, AduanaNoteForm, Id } from "@/types/aduanaQuote";
import { request } from "@/utils/request";
import { sessionBranchId } from "@/utils/sesion";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

const saveTo = <Row = unknown>(path: string, id: number | string | null, data: object) =>
  id
    ? request<Row>({ method: "put", url: url(`${path}/${id}`), headers: JSON_HEADERS, data })
    : request<Row>({ method: "post", url: url(path), headers: JSON_HEADERS, data });

export const useAduanaCatalogStore = defineStore("aduanaCatalog", () => {
  const services = ref<AduanaService[]>([]);
  const regimes = ref<AduanaRegime[]>([]);
  const costIncoterms = ref<AduanaCostIncoterm[]>([]);
  const costs = ref<AduanaPredefinedCost[]>([]);
  const costMultipliers = ref<AduanaCostMultiplier[]>([]);
  const taxes = ref<AduanaTax[]>([]);
  const notes = ref<AduanaNote[]>([]);
  const subtypes = ref<AduanaSubtype[]>([]);
  const subtypeConcepts = ref<AduanaSubtypeConcept[]>([]);
  const subtypeSections = ref<AduanaSubtypeSection[]>([]);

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

  async function loadCostIncoterms(modalityId: number, shipmentId: number) {
    const answer = await request<AduanaCostIncoterm>({
      method: "get",
      url: url("aduana_predefined_costs/incoterms"),
      headers: JSON_HEADERS,
      params: { modality_id: modalityId, shipment_id: shipmentId },
    });
    costIncoterms.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  async function loadCosts(route: AduanaCostRoute) {
    const answer = await request<AduanaPredefinedCost>({
      method: "get",
      url: url("aduana_predefined_costs"),
      headers: JSON_HEADERS,
      params: route,
    });
    costs.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  /** Pricing's own multiplier list for a shipment type, the one its cost screen offers. */
  async function loadCostMultipliers(shipmentId: number) {
    const answer = await request<AduanaCostMultiplier>({
      method: "get",
      url: url("cargar_multiplicador_config_costo"),
      headers: JSON_HEADERS,
      params: { id_shipment: shipmentId, id_branch: sessionBranchId() },
    });
    costMultipliers.value = answer.estadoflag ? answer.data : [];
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

  /** A new cost is created (NUEVO) and a saved one edited (MODIFICAR), one at a time. */
  const saveCost = (route: AduanaCostRoute, form: AduanaCostForm) =>
    request({
      method: form.id ? "put" : "post",
      url: url("aduana_predefined_costs"),
      headers: JSON_HEADERS,
      data: costsPayload(route, form),
    });
  const removeCost = (id: string) =>
    request({ method: "delete", url: url(`aduana_predefined_costs/${id}`), headers: JSON_HEADERS });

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

  async function loadSubtypes() {
    const answer = await request<AduanaSubtype>({ method: "get", url: url("aduana_catalog_subtypes"), headers: JSON_HEADERS });
    subtypes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveSubtype = (form: AduanaSubtypeForm) =>
    saveTo<{ id: number }>("aduana_catalog_subtypes", form.id, { name: form.name, active: form.active });
  const removeSubtype = (id: number) =>
    request({ method: "delete", url: url(`aduana_catalog_subtypes/${id}`), headers: JSON_HEADERS });

  async function loadSubtypeSections(subtypeId: number) {
    const answer = await request<AduanaSubtypeSection>({
      method: "get",
      url: url("aduana_catalog_subtype_sections"),
      headers: JSON_HEADERS,
      params: { subtype_id: subtypeId },
    });
    subtypeSections.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveSubtypeSection = (form: AduanaSubtypeSectionForm) =>
    saveTo<{ id: number }>("aduana_catalog_subtype_sections", form.id, {
      subtype_id: form.subtype_id,
      name: form.name,
      active: form.active,
    });
  const removeSubtypeSection = (id: number) =>
    request({ method: "delete", url: url(`aduana_catalog_subtype_sections/${id}`), headers: JSON_HEADERS });
  const moveSubtypeConcepts = (ids: number[], sectionId: number) =>
    request({
      method: "put",
      url: url("aduana_catalog_subtype_concepts/move"),
      headers: JSON_HEADERS,
      data: { ids, section_id: sectionId },
    });

  async function loadSubtypeConcepts(subtypeId: number) {
    const answer = await request<AduanaSubtypeConcept>({
      method: "get",
      url: url("aduana_catalog_subtype_concepts"),
      headers: JSON_HEADERS,
      params: { subtype_id: subtypeId },
    });
    subtypeConcepts.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

  const saveSubtypeConcept = (form: AduanaSubtypeConceptForm) =>
    saveTo("aduana_catalog_subtype_concepts", form.id, {
      section_id: form.section_id,
      concept: form.concept,
      cost: form.cost,
      active: form.active,
    });
  const removeSubtypeConcept = (id: number) =>
    request({ method: "delete", url: url(`aduana_catalog_subtype_concepts/${id}`), headers: JSON_HEADERS });

  return {
    subtypes,
    loadSubtypes,
    saveSubtype,
    removeSubtype,
    subtypeSections,
    loadSubtypeSections,
    saveSubtypeSection,
    removeSubtypeSection,
    moveSubtypeConcepts,
    subtypeConcepts,
    loadSubtypeConcepts,
    saveSubtypeConcept,
    removeSubtypeConcept,
    notes,
    loadNotes,
    saveNote,
    removeNote,
    services,
    regimes,
    costIncoterms,
    costs,
    costMultipliers,
    taxes,
    loadTaxes,
    saveTax,
    removeTax,
    loadServices,
    loadRegimes,
    loadCostIncoterms,
    loadCosts,
    loadCostMultipliers,
    saveService,
    removeService,
    saveRegime,
    removeRegime,
    saveCost,
    removeCost,
  };
});
