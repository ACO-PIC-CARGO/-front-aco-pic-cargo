import { describe, expect, test } from "vitest";
import {
  blockingStepName,
  calendarDateLabel,
  clientSteps,
  commentSendState,
  customsComment,
  customsDataChanged,
  customsStepOf,
  fillCustomsData,
  dayMonth,
  fromDateAndTime,
  isLastSentComment,
  latestComment,
  dateLabel,
  displayValue,
  stepDateTimeLabel,
  stepDialogPreset,
  toDateAndTime,
  trackingLink,
} from "@/components/HouseFile/houseTrackingFormat";
import type { HouseTrackingPhase, HouseTrackingStep } from "@/types/houseTracking";

const LIMA = "America/Lima";
const MEXICO = "America/Mexico_City";

const step = (over: Partial<HouseTrackingStep> = {}): HouseTrackingStep => ({
  id: 1,
  name: "Pago al proveedor",
  icon: "mdi-currency-usd",
  number: 1,
  visible_to_client: true,
  confirmed_at: null,
  confirmed_by: null,
  sent_at: null,
  scheduled_at: null,
  validation: null,
  validation_result: null,
  validation_result_code: null,
  quote_validity: null,
  state: "next",
  skipped: false,
  allows_skip: false,
  comments: [],
  ...over,
});

test("a comment is the last one the client sees of its step only while the step is sent and no other comment of it is", () => {
  const sent = (id: number) => ({ id, comment: "Nota", sent_at: "2026-10-03T17:00:00Z", author: null, created_at: "2026-10-03T16:00:00Z" });
  const unsent = (id: number) => ({ ...sent(id), sent_at: null });
  const sentStep = (comments: HouseTrackingStep["comments"]) => step({ state: "confirmed", sent_at: "2026-10-03T17:00:00Z", comments });

  expect(isLastSentComment(sentStep([sent(1), unsent(2)]), sent(1))).toBe(true);
  expect(isLastSentComment(sentStep([sent(1), sent(2)]), sent(1))).toBe(false);
  expect(isLastSentComment(sentStep([unsent(1), sent(2)]), unsent(1))).toBe(false);
  expect(isLastSentComment(step({ state: "confirmed", comments: [sent(1)] }), sent(1))).toBe(false);
});

test("timestamps are shown in the company's zone with the project date format", () => {
  expect(dayMonth("2026-10-04T03:30:00Z", LIMA)).toEqual({ day: "03", month: "OCT" });
  expect(dateLabel("2026-01-15T12:00:00Z", LIMA)).toBe("15/ENE/2026");
  expect(dateLabel(null, LIMA)).toBe("–");
  expect(stepDateTimeLabel("2026-10-01T21:40:00.000Z", LIMA)).toBe("01/OCT/2026 16:40");
  expect(stepDateTimeLabel("2026-10-01T21:40:00.000Z", MEXICO)).toBe("01/OCT/2026 15:40");
});

test("a date and time typed in the company's zone survive the trip to ISO and back", () => {
  const iso = fromDateAndTime("2026-10-01", "16:40", LIMA);
  expect(iso).toBe("2026-10-01T21:40:00.000Z");
  expect(fromDateAndTime("2026-10-01", "16:40", MEXICO)).toBe("2026-10-01T22:40:00.000Z");
  expect(stepDateTimeLabel(iso, LIMA)).toBe("01/OCT/2026 16:40");
  expect(toDateAndTime(iso, LIMA)).toEqual({ date: "2026-10-01", time: "16:40" });
  expect(toDateAndTime("2026-01-05T12:03:00Z", LIMA)).toEqual({ date: "2026-01-05", time: "07:03" });
});

test("the client view keeps only the sent steps the client can see, with their sent comments", () => {
  const internal = { id: 1, comment: "Interno", sent_at: null, author: "Ana", created_at: "2026-10-01T15:00:00Z" };
  const shared = { id: 2, comment: "Enviado", sent_at: "2026-10-02T16:00:00Z", author: "Ana", created_at: "2026-10-02T15:00:00Z" };
  const sentStep = step({ state: "confirmed", sent_at: "2026-10-02T14:00:00Z", comments: [shared, internal] });
  const phases = [
    {
      id: 1,
      name: "Fábrica",
      icon: "mdi-factory",
      sort_order: 1,
      status: "in_progress",
      completed_at: null,
      steps: [
        sentStep,
        step({ id: 2, state: "confirmed" }),
        step({ id: 3, visible_to_client: false, sent_at: "2026-10-02T14:00:00Z" }),
      ],
    },
  ] as HouseTrackingPhase[];
  expect(clientSteps(phases)).toEqual([{ ...sentStep, comments: [shared] }]);
});

test("latestComment is the newest comment or nothing", () => {
  const newest = { id: 2, comment: "B", sent_at: "2026-10-02T16:00:00Z", author: null, created_at: "2026-10-02T15:00:00Z" };
  expect(latestComment(step({ comments: [newest] }))).toBe(newest);
  expect(latestComment(step())).toBeNull();
});

test("trackingLink points to the public tracking page of the current site", () => {
  expect(trackingLink("abc-123", "https://aco.example.com")).toBe("https://aco.example.com/tracking/abc-123");
});

test("displayValue shows a dash for missing values and keeps zero", () => {
  expect(displayValue(null)).toBe("—");
  expect(displayValue("")).toBe("—");
  expect(displayValue(0, " kg")).toBe("0 kg");
  expect(displayValue(1250, " kg")).toBe("1250 kg");
});

test("a comment can be sent once its step is confirmed, sent or not, only if the client sees that step", () => {
  const unsent = { id: 3, comment: "Listo", sent_at: null, author: null, created_at: "2026-10-03T15:00:00Z" };
  const sentStep = step({ state: "confirmed", sent_at: "2026-10-03T16:00:00Z" });
  expect(commentSendState(step({ state: "next" }), unsent)).toBe("blocked");
  expect(commentSendState(step({ state: "confirmed" }), unsent)).toBe("ready");
  expect(commentSendState(sentStep, unsent)).toBe("ready");
  expect(commentSendState(sentStep, { ...unsent, sent_at: "2026-10-03T17:00:00Z" })).toBe("sent");
  expect(commentSendState(step({ visible_to_client: false, sent_at: "2026-10-03T16:00:00Z" }), unsent)).toBe("internal");
});

test("a comment marked sent shows as sent only once the client sees its step", () => {
  const backfilled = { id: 4, comment: "Público", sent_at: "2026-10-03T17:00:00Z", author: null, created_at: "2026-10-03T15:00:00Z" };
  expect(commentSendState(step({ state: "next" }), backfilled)).toBe("blocked");
});

test("the step dialog saves an estimate, confirms starting from it, or corrects a confirmed date", () => {
  const planned = step({ scheduled_at: "2026-11-03T15:00:00Z" });
  expect(stepDialogPreset(planned, "date")).toEqual({
    title: "Fecha de «Pago al proveedor»",
    action: "Guardar fecha",
    initial: "2026-11-03T15:00:00Z",
  });
  expect(stepDialogPreset(planned, "confirm")).toEqual({
    title: "Confirmar «Pago al proveedor»",
    action: "Confirmar",
    initial: "2026-11-03T15:00:00Z",
  });
  expect(stepDialogPreset(step(), "confirm").initial).toBeNull();
  expect(
    stepDialogPreset(
      step({ state: "confirmed", confirmed_at: "2026-11-01T12:00:00Z", scheduled_at: "2026-11-03T15:00:00Z" }),
      "confirm",
    ),
  ).toEqual({ title: "Corregir fecha de «Pago al proveedor»", action: "Guardar fecha", initial: "2026-11-01T12:00:00Z" });
});

test("a calendar date shows its day with the month's first three letters and the year, and a missing one a dash", () => {
  expect(calendarDateLabel("2026-10-19")).toBe("19/OCT/2026");
  expect(calendarDateLabel("2026-01-01")).toBe("01/ENE/2026");
  expect(calendarDateLabel(null)).toBe("—");
});

test("a blocked step waits on the first pending step that does not let the next ones go first", () => {
  const steps = [
    step({ id: 1, name: "Pago al proveedor", state: "next", allows_skip: true }),
    step({ id: 2, name: "Mercancía lista para envío", state: "next" }),
    step({ id: 3, name: "Fecha de Cut Off", state: "blocked" }),
  ];

  expect(blockingStepName(steps)).toBe("Mercancía lista para envío");
  expect(blockingStepName([step({ state: "confirmed" })])).toBeNull();
});

describe("customs data in comments", () => {
  const rojo = "Canal rojo: Aduanas asignó canal rojo. No. de Dua (Declaracion de Aduana) xxxxxxxx";
  const verde = "Canal verde: Aduanas asignó canal verde. Pendiente de autorización de levante.";
  const retiro = "Retiro pendiente: Coordinamos el retiro para el dia xxxx.";
  const data = { declaration: "118-2026-10-1", channel: "rojo" };

  test("the example xxxxxxxx is replaced by the channel and the declaration written in Datos de Aduana", () => {
    expect(fillCustomsData(rojo, data)).toBe("Canal rojo: Aduanas asignó canal rojo. Canal: ROJO. N° de declaración: 118-2026-10-1.");
    expect(fillCustomsData(verde, { ...data, channel: "VERDE" })).toBe(`${verde} Canal: VERDE. N° de declaración: 118-2026-10-1.`);
    expect(fillCustomsData(retiro, data)).toBe(retiro);
    expect(fillCustomsData(rojo, { declaration: "", channel: "" })).toBe(rojo);
  });

  test("the customs step comment carries the channel and declaration, with or without predefined comments", () => {
    const step = "Canal / N° de declaración";
    const options = [{ comment: verde }, { comment: rojo }];
    expect(customsComment(step, options, data)).toBe(fillCustomsData(rojo, data));
    expect(customsComment(step, [], data)).toBe("Canal: ROJO. N° de declaración: 118-2026-10-1.");
    expect(customsComment(step, options, { ...data, channel: "" })).toBe("N° de declaración: 118-2026-10-1.");
    expect(customsComment(step, options, { declaration: "", channel: "" })).toBeNull();
    expect(customsComment("Presentado en Aduana", options, data)).toBeNull();
  });

  test("only a changed channel or declaration adds a comment when the house is saved", () => {
    expect(customsDataChanged({ declaration: "", channel: "" }, data)).toBe(true);
    expect(customsDataChanged({ declaration: "118-2026-10-1", channel: "ROJO" }, data)).toBe(false);
    expect(customsDataChanged(data, { ...data, declaration: "118-2026-10-2" })).toBe(true);
    expect(customsDataChanged(data, { declaration: "", channel: "" })).toBe(false);
  });

  test("finds the customs step among the phases", () => {
    const phases = [{ steps: [{ name: "ETA" }, { name: "Canal / N° de declaración" }] }] as never;
    expect(customsStepOf(phases)?.name).toBe("Canal / N° de declaración");
    expect(customsStepOf([] as never)).toBeNull();
  });
});
