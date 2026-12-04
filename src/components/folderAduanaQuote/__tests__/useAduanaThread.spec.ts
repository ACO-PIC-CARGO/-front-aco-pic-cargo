import { beforeEach, expect, test, vi } from "vitest";
import { ref } from "vue";
import { flushPromises } from "@vue/test-utils";
import { aduanaThreadChanged, useAduanaThread } from "../useAduanaThread";
import { listAduanaQuoteMessages, sendAduanaQuoteMessage } from "../aduanaQuoteFlowApi";

vi.mock("../aduanaQuoteFlowApi", () => ({ listAduanaQuoteMessages: vi.fn(), sendAduanaQuoteMessage: vi.fn() }));

const answer = (data: unknown[]) => ({ estadoflag: true, mensaje: "", tipomensaje: "", data });
const refused = (mensaje: string, tipomensaje = "TMSGADV") => ({ estadoflag: false, mensaje, tipomensaje, data: [] });
const message = (id: number, body = "hola") => ({
  id, direction: "sales_to_pricing", body, author_name: "Ana", recipient_name: "Pricing",
  created_at: "2026-12-04T10:00:00Z", is_creation_note: false,
});

beforeEach(() => vi.resetAllMocks());

test("a quote without messages shows an empty thread, not an error", async () => {
  vi.mocked(listAduanaQuoteMessages).mockResolvedValue(refused("No se encontraron registros", "TMSGINF") as never);

  const thread = useAduanaThread(ref(1), vi.fn());
  await flushPromises();

  expect(thread.messages.value).toEqual([]);
  expect(thread.errorText.value).toBe("");
});

test("a failed reload keeps the messages already shown and says why", async () => {
  vi.mocked(listAduanaQuoteMessages).mockResolvedValueOnce(answer([message(1)]) as never);
  const thread = useAduanaThread(ref(1), vi.fn());
  await flushPromises();
  // Every thread still open reloads on the signal, so each one gets this answer.
  vi.mocked(listAduanaQuoteMessages).mockResolvedValue(refused("No pudimos conectar con el servidor.", "TMSGERR") as never);

  aduanaThreadChanged();
  await flushPromises();

  expect(thread.count.value).toBe(1);
  expect(thread.errorText.value).toBe("No pudimos conectar con el servidor.");
});

test("sending posts the trimmed draft, reports it and reloads the thread", async () => {
  vi.mocked(listAduanaQuoteMessages).mockResolvedValueOnce(answer([]) as never).mockResolvedValueOnce(answer([message(9, "nota")]) as never);
  vi.mocked(sendAduanaQuoteMessage).mockResolvedValue(answer([{ id: 9, direction: "sales_to_pricing", created_at: "x" }]) as never);
  const onSent = vi.fn();
  const thread = useAduanaThread(ref(1), onSent);
  await flushPromises();

  thread.draft.value = "  nota  ";
  await thread.send();

  expect(sendAduanaQuoteMessage).toHaveBeenCalledWith(1, "nota");
  expect(onSent).toHaveBeenCalledWith({ id: 9, direction: "sales_to_pricing", created_at: "x", body: "nota" });
  expect(thread.draft.value).toBe("");
  expect(thread.messages.value.map((item) => item.body)).toEqual(["nota"]);
});

test("a refused message keeps the draft and says why", async () => {
  vi.mocked(listAduanaQuoteMessages).mockResolvedValue(answer([]) as never);
  vi.mocked(sendAduanaQuoteMessage).mockResolvedValue(refused("El mensaje es demasiado largo: usa hasta 2000 caracteres.") as never);
  const onSent = vi.fn();
  const thread = useAduanaThread(ref(1), onSent);
  await flushPromises();

  thread.draft.value = "nota";
  await thread.send();

  expect(thread.draft.value).toBe("nota");
  expect(thread.errorText.value).toBe("El mensaje es demasiado largo: usa hasta 2000 caracteres.");
  expect(onSent).not.toHaveBeenCalled();
});
