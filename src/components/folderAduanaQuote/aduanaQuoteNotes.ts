import type { AduanaNote, NoteKind, QuoteNotes, QuoteOption, QuoteService } from "@/types/aduanaQuote";

const filled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
const dayMonthYear = (isoDay: string) => isoDay.split("-").reverse().join("/");

const textsOf = (notes: AduanaNote[], kind: NoteKind) =>
  notes
    .filter((note) => note.active && note.kind === kind)
    .sort((a, b) => a.position - b.position)
    .map((note) => note.text);

const validityOf = (option: QuoteOption) =>
  `Opción ${option.number}: válida hasta el ${dayMonthYear(option.valid_until)}` +
  (filled(option.transit_days) ? `, tiempo de tránsito ${option.transit_days} días.` : ".");

/** The notes a quote starts with; the user edits them before saving. */
export const defaultNotes = (services: QuoteService[], notes: AduanaNote[], options: QuoteOption[]): QuoteNotes => ({
  MAIN: textsOf(notes, "MAIN"),
  INCLUDES: [
    ...services.filter((service) => service.included).map((service) => service.name),
    ...textsOf(notes, "INCLUDES"),
    ...options.filter((option) => option.selected).map(validityOf),
  ],
  EXCLUDES: [...services.filter((service) => !service.included).map((service) => service.name), ...textsOf(notes, "EXCLUDES")],
});
