import { describe, expect, test } from "vitest";
import { cascadeDetail, conceptFormFrom, conceptPayload, conceptsBySection, pruneSelection } from "../aduanaSubtypeSections";

const concept = (id: number, section_id: number) => ({
  id,
  subtype_id: 1,
  section_id,
  concept: `C${id}`,
  cost: "0.00",
  multiplier_code: "1",
  multiplier: "EMBARQUE",
  use_minimum: false,
  minimum: "0.0000",
  active: true,
});

describe("conceptsBySection", () => {
  test("groups concepts by section and keeps the server order inside each group", () => {
    const groups = conceptsBySection([concept(1, 10), concept(2, 20), concept(3, 10)]);
    expect(groups.get(10)?.map((row) => row.id)).toEqual([1, 3]);
    expect(groups.get(20)?.map((row) => row.id)).toEqual([2]);
  });

  test("a section without concepts has no group", () => {
    expect(conceptsBySection([concept(1, 10)]).get(30)).toBeUndefined();
  });
});

describe("cascadeDetail", () => {
  test("names only the parts that exist, in singular or plural", () => {
    expect(cascadeDetail(0, 0)).toBe("");
    expect(cascadeDetail(1, 0)).toBe("1 sección");
    expect(cascadeDetail(2, 1)).toBe("2 secciones y 1 concepto");
    expect(cascadeDetail(0, 14)).toBe("14 conceptos");
  });
});

describe("pruneSelection", () => {
  test("keeps each selected concept only while it is still listed in the same section", () => {
    const concepts = [concept(1, 10), concept(2, 20), concept(3, 20)];
    const selection = { "10": [1, 2], "20": ["3", 4] };
    expect(pruneSelection(selection, concepts)).toEqual({ "10": [1], "20": ["3"] });
  });
});

describe("concept form", () => {
  test("a saved concept opens with its minimum only when the minimum applies", () => {
    const withMinimum = { ...concept(1, 10), multiplier_code: "13", use_minimum: true, minimum: "25.5000" };
    expect(conceptFormFrom(withMinimum)).toMatchObject({ multiplier_code: "13", use_minimum: true, minimum: 25.5 });
    expect(conceptFormFrom(concept(2, 10)).minimum).toBeNull();
  });

  test("saving sends the minimum only when it applies", () => {
    const form = { id: null, section_id: 10, concept: "Agente", cost: "5", multiplier_code: "1", use_minimum: false, minimum: "40", active: true };
    expect(conceptPayload(form)).toEqual({
      section_id: 10, concept: "Agente", cost: "5", multiplier_code: "1", use_minimum: false, minimum: null, active: true,
    });
    expect(conceptPayload({ ...form, use_minimum: true }).minimum).toBe(40);
    expect(conceptPayload({ ...form, use_minimum: true, minimum: "" }).minimum).toBeNull();
  });
});
