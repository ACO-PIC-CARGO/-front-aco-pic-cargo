import { describe, expect, test } from "vitest";
import { defaultNotes } from "@/components/folderAduanaQuote/aduanaQuoteNotes";
import { newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { AduanaNote, QuoteService } from "@/types/aduanaQuote";

const note = (id: number, kind: AduanaNote["kind"], text: string, position: number, active = true): AduanaNote => ({
  id, kind, text, position, active,
});
const services: QuoteService[] = [
  { service_id: 1, name: "Despacho aduanero", position: 1, included: true },
  { service_id: 2, name: "Almacenaje", position: 2, included: false },
];
const notes = [
  note(1, "MAIN", "Segunda", 2),
  note(2, "MAIN", "Primera", 1),
  note(3, "INCLUDES", "Asesoría", 1),
  note(4, "EXCLUDES", "Impuestos no previstos", 1),
  note(5, "MAIN", "Inactiva", 0, false),
];

describe("defaultNotes", () => {
  test("main notes by position; includes = checked services, notes and validity; excludes = unchecked services and notes", () => {
    const options = [newOption(1, "2026-11-27"), { ...newOption(2, "2026-11-27"), selected: false }];

    expect(defaultNotes(services, notes, options)).toEqual({
      MAIN: ["Primera", "Segunda"],
      INCLUDES: ["Despacho aduanero", "Asesoría", "Opción 1: válida hasta el 04/12/2026, tiempo de tránsito 35 días."],
      EXCLUDES: ["Almacenaje", "Impuestos no previstos"],
    });
  });

  test("an option without transit days states only its validity", () => {
    const options = [{ ...newOption(1, "2026-11-27"), transit_days: null }];

    expect(defaultNotes(services, [], options).INCLUDES).toEqual(["Despacho aduanero", "Opción 1: válida hasta el 04/12/2026."]);
  });
});
