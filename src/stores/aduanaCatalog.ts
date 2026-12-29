import { defineStore } from "pinia";
import { ref } from "vue";
import { taxPayload } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { conceptPayload } from "@/components/Configuracion/Aduanas/aduanaSubtypeSections";
import type {
  AduanaRegime,
  AduanaRegimeForm,
  AduanaSubtype,
  AduanaSubtypeConcept,
  AduanaSubtypeConceptForm,
  AduanaSubtypeForm,
  AduanaSubtypeMultiplier,
  AduanaSubtypeSection,
  AduanaSubtypeSectionForm,
  AduanaTax,
  AduanaTaxForm,
} from "@/types/aduanaCatalog";
import type { AduanaNote, AduanaNoteForm, Id } from "@/types/aduanaQuote";
import { request } from "@/utils/request";

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

const saveTo = <Row = unknown>(path: string, id: number | string | null, data: object) =>
  id
    ? request<Row>({ method: "put", url: url(`${path}/${id}`), headers: JSON_HEADERS, data })
    : request<Row>({ method: "post", url: url(path), headers: JSON_HEADERS, data });

export const useAduanaCatalogStore = defineStore("aduanaCatalog", () => {
  const regimes = ref<AduanaRegime[]>([]);
  const taxes = ref<AduanaTax[]>([]);
  const notes = ref<AduanaNote[]>([]);
  const subtypes = ref<AduanaSubtype[]>([]);

  async function loadRegimes() {
    const answer = await request<AduanaRegime>({ method: "get", url: url("aduana_catalog_regimes"), headers: JSON_HEADERS });
    regimes.value = answer.estadoflag ? answer.data : [];
    return answer;
  }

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

  const loadSubtypeSections = (subtypeId: Id) =>
    request<AduanaSubtypeSection>({
      method: "get",
      url: url("aduana_catalog_subtype_sections"),
      headers: JSON_HEADERS,
      params: { subtype_id: subtypeId },
    });

  const saveSubtypeSection = (form: AduanaSubtypeSectionForm) =>
    saveTo<{ id: number }>("aduana_catalog_subtype_sections", form.id, {
      subtype_id: form.subtype_id,
      name: form.name,
      active: form.active,
    });
  const removeSubtypeSection = (id: Id) =>
    request({ method: "delete", url: url(`aduana_catalog_subtype_sections/${id}`), headers: JSON_HEADERS });
  const moveSubtypeConcepts = (ids: Id[], sectionId: Id) =>
    request({
      method: "put",
      url: url("aduana_catalog_subtype_concepts/move"),
      headers: JSON_HEADERS,
      data: { ids, section_id: sectionId },
    });

  const setSubtypeConceptsActive = (ids: Id[], active: boolean) =>
    request({ method: "put", url: url("aduana_catalog_subtype_concepts/active"), headers: JSON_HEADERS, data: { ids, active } });

  const loadSubtypeConcepts = (subtypeId: Id) =>
    request<AduanaSubtypeConcept>({
      method: "get",
      url: url("aduana_catalog_subtype_concepts"),
      headers: JSON_HEADERS,
      params: { subtype_id: subtypeId },
    });

  const saveSubtypeConcept = (form: AduanaSubtypeConceptForm) =>
    saveTo("aduana_catalog_subtype_concepts", form.id, conceptPayload(form));
  const loadSubtypeMultipliers = () =>
    request<AduanaSubtypeMultiplier>({ method: "get", url: url("aduana_catalog_subtype_multipliers"), headers: JSON_HEADERS });
  const removeSubtypeConcept = (id: Id) =>
    request({ method: "delete", url: url(`aduana_catalog_subtype_concepts/${id}`), headers: JSON_HEADERS });

  return {
    subtypes,
    loadSubtypes,
    saveSubtype,
    removeSubtype,
    loadSubtypeSections,
    saveSubtypeSection,
    removeSubtypeSection,
    moveSubtypeConcepts,
    setSubtypeConceptsActive,
    loadSubtypeConcepts,
    loadSubtypeMultipliers,
    saveSubtypeConcept,
    removeSubtypeConcept,
    notes,
    loadNotes,
    saveNote,
    removeNote,
    regimes,
    taxes,
    loadTaxes,
    saveTax,
    removeTax,
    loadRegimes,
    saveRegime,
    removeRegime,
  };
});
