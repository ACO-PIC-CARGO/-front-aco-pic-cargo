import moment from "moment-timezone";
import { SHORT_MONTHS, shortDate } from "@/utils/dates";
import { inTimeZone } from "@/utils/timeZone";
import type { HouseTrackingComment, HouseTrackingPhase, HouseTrackingStep, SendState, StepDialogMode } from "@/types/houseTracking";

export const dayMonth = (iso: string, timeZone: string) => {
  const date = inTimeZone(iso, timeZone);
  return { day: date.format("DD"), month: SHORT_MONTHS[date.month()]! };
};

export const dateLabel = (iso: string | null, timeZone: string): string =>
  iso ? shortDate(inTimeZone(iso, timeZone)) : "–";

export const calendarDateLabel = (day: string | null | undefined): string =>
  day ? shortDate(moment(day, "YYYY-MM-DD")) : "—";

export const stepDateTimeLabel = (iso: string, timeZone: string): string => {
  const date = inTimeZone(iso, timeZone);
  return `${shortDate(date)} ${date.format("HH:mm")}`;
};

export const toDateAndTime = (value: moment.MomentInput, timeZone: string) => {
  const date = inTimeZone(value, timeZone);
  return { date: date.format("YYYY-MM-DD"), time: date.format("HH:mm") };
};

export const fromDateAndTime = (date: string, time: string, timeZone: string): string =>
  moment.tz(`${date} ${time}`, "YYYY-MM-DD HH:mm", timeZone).toISOString();

export const todayIn = (timeZone: string): string => moment.tz(timeZone).format("YYYY-MM-DD");

export const clientSteps = (phases: HouseTrackingPhase[]): HouseTrackingStep[] =>
  phases
    .flatMap((phase) => phase.steps)
    .filter((step) => step.visible_to_client && step.sent_at)
    .map((step) => ({ ...step, comments: step.comments.filter((comment) => comment.sent_at) }));

export const displayValue = (value: unknown, unit = ""): string =>
  value || value === 0 ? `${value}${unit}` : "—";

export const latestComment =(step: HouseTrackingStep): HouseTrackingComment | null => step.comments[0] ?? null;

export const trackingLink = (token: string, origin = window.location.origin): string => `${origin}/tracking/${token}`;

export const commentSendState = (step: HouseTrackingStep, comment: HouseTrackingComment): SendState => {
  if (!step.visible_to_client) return "internal";
  if (step.state !== "confirmed") return "blocked";
  return comment.sent_at && step.sent_at ? "sent" : "ready";
};

export const isLastSentComment = (step: HouseTrackingStep, comment: HouseTrackingComment): boolean =>
  !!step.sent_at && !!comment.sent_at && step.comments.every((other) => other.id === comment.id || !other.sent_at);

export const stepDialogPreset =(step: HouseTrackingStep, mode: StepDialogMode) => {
  if (mode === "date") return { title: `Fecha de «${step.name}»`, action: "Guardar fecha", initial: step.scheduled_at };
  if (step.confirmed_at) {
    return { title: `Corregir fecha de «${step.name}»`, action: "Guardar fecha", initial: step.confirmed_at };
  }
  return { title: `Confirmar «${step.name}»`, action: "Confirmar", initial: step.scheduled_at };
};

export const blockingStepName = (steps: HouseTrackingStep[]): string | null =>
  steps.find((step) => step.state === "next" && !step.allows_skip)?.name ?? null;

// Datos de Aduana del house (N° de declaración y canal) que completan el comentario del paso de Aduanas
export interface CustomsData {
  declaration: string;
  channel: string;
}

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const isChannelComment = (text: string) => plain(text).startsWith("canal ");
const MENTIONS_DUA = /\bdua\b|declaraci[oó]n de aduana/i;
// "No. de Dua (Declaracion de Aduana) xxxxxxxx": el xxxxxxxx del comentario predefinido es solo un ejemplo
const DUA_EXAMPLE = /\s*No\.?\s*de\s*Dua\s*(\(Declaraci[oó]n de Aduana\))?\s*:?\s*x{3,}\.?/i;
const X_EXAMPLE = /\s*\bx{3,}\b\.?/i;

/** "Canal: ROJO. N° de declaración: 118-2026-10-1." con lo que se llenó en Datos de Aduana ("" si no hay nada). */
export const customsDataLine = (data: CustomsData): string =>
  [
    data.channel.trim() && `Canal: ${data.channel.trim().toUpperCase()}.`,
    data.declaration.trim() && `N° de declaración: ${data.declaration.trim()}.`,
  ].filter(Boolean).join(" ");

/** Comentario predefinido de Aduana (canal / DUA) sin el ejemplo "xxxxxxxx" y con el canal y la declaración reales. */
export const fillCustomsData = (text: string, data: CustomsData): string => {
  if (!isChannelComment(text) && !MENTIONS_DUA.test(text)) return text;
  const line = customsDataLine(data);
  if (!line) return text;
  const base = text.replace(DUA_EXAMPLE, "").replace(X_EXAMPLE, "").trimEnd();
  return `${base} ${line}`.trim();
};

/** Paso "Canal / N° de declaración" del tracking (mismo nombre en todas las sucursales). */
export const isCustomsStep = (stepName: string): boolean => {
  const name = plain(stepName);
  return name.includes("canal") && name.includes("declaracion");
};

export const customsStepOf = (phases: HouseTrackingPhase[]): HouseTrackingStep | null =>
  phases.flatMap((phase) => phase.steps ?? []).find((step) => isCustomsStep(step.name)) ?? null;

/** El canal o el N° de declaración cambió al guardar el house (y quedó algo escrito). */
export const customsDataChanged = (before: CustomsData, after: CustomsData): boolean =>
  !!customsDataLine(after)
  && (before.channel.trim().toUpperCase() !== after.channel.trim().toUpperCase() || before.declaration.trim() !== after.declaration.trim());

/** Comentario del paso "Canal / N° de declaración": el predefinido del canal elegido (si hay) + canal y declaración. null en otros pasos. */
export const customsComment = (stepName: string, options: { comment: string }[], data: CustomsData): string | null => {
  if (!isCustomsStep(stepName)) return null;
  const line = customsDataLine(data);
  if (!line) return null;
  const channel = plain(data.channel);
  const option = channel ? options.find((item) => plain(item.comment).startsWith(`canal ${channel}`)) : undefined;
  return option ? fillCustomsData(option.comment, data) : line;
};
