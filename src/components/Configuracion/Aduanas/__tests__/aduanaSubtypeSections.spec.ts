import { describe, expect, test } from "vitest";
import { cascadeDetail, conceptsBySection, pruneSelection } from "../aduanaSubtypeSections";

const concept = (id: number, section_id: number) => ({
  id,
  subtype_id: 1,
  section_id,
  concept: `C${id}`,
  cost: "0.00",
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
