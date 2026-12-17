import { describe, expect, test } from "vitest";
import { defaultNotes } from "@/components/folderAduanaQuote/aduanaQuoteNotes";
import { lineFromConcept, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { AduanaNote, ConceptCandidate } from "@/types/aduanaQuote";

const note = (id: number, kind: AduanaNote["kind"], text: string, position: number, active = true): AduanaNote => ({
  id, kind, text, position, active,
});
const concept = (id: string, section: string, name: string): ConceptCandidate => ({
  id, section_id: section, section, concept: name, multiplier_code: "1", cost: "10", minimum: "0", use_minimum: false,
});
const despacho = concept("1", "Despacho aduanero", "Honorarios");
const custodia = concept("2", "Despacho aduanero", "Custodia");
const almacenaje = concept("3", "Almacenaje", "Almacenaje diario");
const candidates = [despacho, custodia, almacenaje];
const checked = (option: ReturnType<typeof newOption>) => ({ ...option, lines: [lineFromConcept(despacho)] });
const notes = [
  note(1, "MAIN", "Segunda", 2),
  note(2, "MAIN", "Primera", 1),
  note(3, "INCLUDES", "Asesoría", 1),
  note(4, "EXCLUDES", "Impuestos no previstos", 1),
  note(5, "MAIN", "Inactiva", 0, false),
];

describe("defaultNotes", () => {
  test("main by position; includes = sections with a checked concept, notes, validity; excludes = unchecked concepts, notes", () => {
    const options = [checked(newOption(1, "2026-11-27")), { ...newOption(2, "2026-11-27"), selected: false }];

    expect(defaultNotes(candidates, notes, options)).toEqual({
      MAIN: ["Primera", "Segunda"],
      INCLUDES: ["Despacho aduanero", "Asesoría", "Opción 1: válida hasta el 04/12/2026, tiempo de tránsito 35 días."],
      EXCLUDES: ["Custodia", "Almacenaje diario", "Impuestos no previstos"],
    });
  });

  test("an option without transit days states only its validity", () => {
    const options = [{ ...checked(newOption(1, "2026-11-27")), transit_days: null }];

    expect(defaultNotes(candidates, [], options).INCLUDES).toEqual(["Despacho aduanero", "Opción 1: válida hasta el 04/12/2026."]);
  });
});
