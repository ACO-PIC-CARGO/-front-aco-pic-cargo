import Swal from "sweetalert2";
import type { SweetAlertIcon, SweetAlertOptions, SweetAlertResult } from "sweetalert2";
import "@/styles/aduana-notice.css";

/** Plain text, or pieces of it with `accent` and `pill` in between; people's own words are never read as markup. */
type NoticeCopy = string | (string | HTMLElement)[];

export type NoticeKind = "notice" | "question" | "link" | "success" | "failure" | "loss";

export interface AduanaNotice extends Pick<SweetAlertOptions, "allowEnterKey" | "allowEscapeKey" | "allowOutsideClick" | "showCloseButton" | "didOpen"> {
  title: NoticeCopy;
  text?: NoticeCopy;
  /** What to do, one action per step: they replace the text, and the notice is read and closed. */
  steps?: NoticeCopy[];
  confirm?: string;
  cancel?: string;
  deny?: string;
}

const BILL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M15.5 2.5H5v19h14V6zM15.5 2.5V6H19M8 6h4M8 9h7"/><path d="M14 13.2c-.4-.8-3.8-1-3.8.6s3.8.8 3.8 2.4-3.4 1.4-4 .4M12 11.8v6.4"/></svg>';
const icon = (name: string) => `<i class="mdi mdi-${name}"></i>`;

const KINDS: Record<NoticeKind, { icon: SweetAlertIcon; iconHtml: string; danger?: boolean }> = {
  notice: { icon: "warning", iconHtml: BILL },
  question: { icon: "question", iconHtml: icon("help-circle-outline") },
  link: { icon: "question", iconHtml: icon("link-variant") },
  success: { icon: "success", iconHtml: icon("check-circle-outline") },
  failure: { icon: "error", iconHtml: icon("alert-outline"), danger: true },
  loss: { icon: "warning", iconHtml: icon("alert-outline"), danger: true },
};

const marked = (tag: "strong" | "mark", className: string) => (text: string) => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};
export const accent = marked("strong", "aduana-notice__accent");
export const strong = marked("strong", "aduana-notice__strong");
export const pill = marked("mark", "aduana-notice__pill");

const joined = (tag: "span" | "li" | "ol", pieces: (string | HTMLElement)[]) => {
  const element = document.createElement(tag);
  element.append(...pieces);
  return element;
};
const listed = (steps: NoticeCopy[]) => joined("ol", steps.map((step) => joined("li", [step].flat())));

/** Every notice of the Aduanas screens: teal to inform or move on, red for a failure or for what loses work. */
export function aduanaNotice(
  kind: NoticeKind,
  { title, text, steps, confirm = steps ? "Cerrar" : "Entendido", cancel, deny, ...options }: AduanaNotice,
): Promise<SweetAlertResult> {
  const { danger, ...look } = KINDS[kind];
  const popup = ["aduana-notice", danger && "aduana-notice--danger", steps && "aduana-notice--steps"].filter(Boolean).join(" ");
  return Swal.fire({
    ...(steps ? {} : look),
    ...(typeof title === "string" ? { titleText: title } : { title: joined("span", title) }),
    ...(typeof text === "string" ? { text } : text && { html: joined("span", text) }),
    ...(steps && { html: listed(steps) }),
    showCloseButton: !steps,
    closeButtonHtml: icon("close"),
    closeButtonAriaLabel: "Cerrar",
    confirmButtonText: confirm,
    showCancelButton: Boolean(cancel),
    cancelButtonText: cancel,
    showDenyButton: Boolean(deny),
    denyButtonText: deny,
    reverseButtons: true,
    buttonsStyling: false,
    allowOutsideClick: !cancel && !deny,
    customClass: {
      container: "aduana-notice-backdrop",
      popup,
      icon: "aduana-notice__icon",
      title: "aduana-notice__title",
      htmlContainer: "aduana-notice__text",
      actions: "aduana-notice__actions",
      closeButton: "aduana-notice__close",
      confirmButton: "aduana-notice__button aduana-notice__button--main",
      denyButton: "aduana-notice__button",
      cancelButton: "aduana-notice__button",
    },
    ...options,
  });
}
