import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import http from "@/api/http";
import { newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

const httpMock = vi.mocked(http as unknown as (config: unknown) => Promise<{ data: unknown }>);
const VALID_UNTIL = (day: string) => `Opción 1: válida hasta el ${day}, tiempo de tránsito 35 días.`;

describe("aduanaQuote store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  test("untouched notes follow later option changes; edited notes are flagged when they fall behind", () => {
    const store = useAduanaQuoteStore();
    store.options = [newOption(1, "2026-11-27")];
    store.ensureNotes();
    store.options[0]!.valid_until = "2026-12-10";
    store.ensureNotes();

    expect(store.notes.INCLUDES).toContain(VALID_UNTIL("10/12/2026"));
    expect(store.notesOutdated).toBe(false);

    store.notesTouched = true;
    store.options[0]!.valid_until = "2026-12-15";
    expect(store.notesOutdated).toBe(true);

    store.resetNotes();
    expect(store.notes.INCLUDES).toContain(VALID_UNTIL("15/12/2026"));
    expect(store.notesOutdated).toBe(false);
  });

  test("a second save while the first is still on its way reuses it, so one quote is created", async () => {
    let answer: (value: { data: unknown }) => void = () => {};
    httpMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const store = useAduanaQuoteStore();

    const first = store.save(false);
    const second = store.save(false);
    answer({ data: { estadoflag: true, mensaje: "Borrador 1 guardado.", tipomensaje: "TMSGSUC", data: [{ id: 1, number: 1 }] } });

    expect(await second).toBe(await first);
    expect(httpMock).toHaveBeenCalledTimes(1);
  });
});
