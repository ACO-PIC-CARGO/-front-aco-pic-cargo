import type { AduanaNote, ConceptCandidate, NoteKind, QuoteNotes, QuoteOption } from "@/types/aduanaQuote";
import { conceptChecked, sectionsOf } from "./aduanaQuoteLines";
import { dayMonthYear } from "./aduanaQuoteFormat";
import { filled } from "./aduanaQuoteQuantity";

const textsOf = (notes: AduanaNote[], kind: NoteKind) =>
  notes
    .filter((note) => note.active && note.kind === kind)
    .sort((a, b) => a.position - b.position)
    .map((note) => note.text);

const validityOf = (option: QuoteOption) =>
  `Opción ${option.number}: válida hasta el ${dayMonthYear(option.valid_until)}` +
  (filled(option.transit_days) ? `, tiempo de tránsito ${option.transit_days} días.` : ".");

/** The notes a quote starts with: the sections it charges, the concepts left out, the catalog notes and validity. */
export const defaultNotes = (candidates: ConceptCandidate[], notes: AduanaNote[], options: QuoteOption[]): QuoteNotes => {
  const charged = sectionsOf(candidates, options).filter((section) =>
    options.some((option) => option.lines.some((line) => line.section_name === section.name)),
  );
  return {
    MAIN: textsOf(notes, "MAIN"),
    INCLUDES: [
      ...charged.map((section) => section.name),
      ...textsOf(notes, "INCLUDES"),
      ...options.filter((option) => option.selected).map(validityOf),
    ],
    EXCLUDES: [
      ...candidates.filter((candidate) => !conceptChecked(options, candidate.id)).map((candidate) => candidate.concept),
      ...textsOf(notes, "EXCLUDES"),
    ],
  };
};
