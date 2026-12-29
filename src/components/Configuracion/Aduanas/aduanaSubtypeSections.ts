import type { AduanaSubtypeConcept, AduanaSubtypeConceptForm } from "@/types/aduanaCatalog";
import type { Id } from "@/types/aduanaQuote";

export const amountOf = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`);

export const cascadeDetail = (sections: number, concepts: number) =>
  [sections && amountOf(sections, "sección", "secciones"), concepts && amountOf(concepts, "concepto", "conceptos")]
    .filter(Boolean)
    .join(" y ");

export function conceptsBySection(concepts: AduanaSubtypeConcept[]) {
  const groups = new Map<Id, AduanaSubtypeConcept[]>();
  for (const concept of concepts) groups.set(concept.section_id, [...(groups.get(concept.section_id) ?? []), concept]);
  return groups;
}

export const conceptFormFrom = (concept: AduanaSubtypeConcept): AduanaSubtypeConceptForm => ({
  id: concept.id,
  section_id: concept.section_id,
  concept: concept.concept,
  cost: concept.cost,
  multiplier_code: concept.multiplier_code,
  use_minimum: concept.use_minimum,
  minimum: concept.use_minimum ? Number(concept.minimum) : null,
  active: concept.active,
});

const amountOrNull = (value: number | string | null) => (value === null || String(value).trim() === "" ? null : Number(value));

export const conceptPayload = (form: AduanaSubtypeConceptForm) => ({
  section_id: form.section_id,
  concept: form.concept,
  cost: form.cost,
  multiplier_code: form.multiplier_code,
  use_minimum: form.use_minimum,
  minimum: form.use_minimum ? amountOrNull(form.minimum) : null,
  active: form.active,
});

/** Concepts a bulk change touches: the marked ones, or the whole section when none is marked; only those that would change. */
export const conceptsToSwitch = (concepts: AduanaSubtypeConcept[], selected: Id[], active: boolean) =>
  concepts.filter((concept) => (!selected.length || selected.includes(concept.id)) && concept.active !== active);

/** Selected concept ids per section id; each table keeps its own so a header checkbox reflects only its rows. */
export type SectionSelection = Record<string, Id[]>;

export function pruneSelection(selection: SectionSelection, concepts: AduanaSubtypeConcept[]): SectionSelection {
  const sectionOf = new Map(concepts.map((concept) => [String(concept.id), String(concept.section_id)]));
  return Object.fromEntries(
    Object.entries(selection).map(([sectionId, ids]) => [sectionId, ids.filter((id) => sectionOf.get(String(id)) === sectionId)]),
  );
}
