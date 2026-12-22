import { accent, aduanaNotice, pill, strong } from "@/utils/aduanaNotice";
import type { QuoteSide } from "./quoteConsolidationApi";

/** Both quotes were matched by their client; Pricing undoes the unification from its view, Aduanas also while editing. */
export const explainClientLocked = (side: QuoteSide) =>
  aduanaNotice("notice", {
    title: "No se puede cambiar el cliente",
    steps: [
      ...(side === "pricing" ? [["Abre esta cotización en ", accent("Ver"), "."]] : []),
      ["Ve a ", accent("Unificar Cotización"), " y pulsa ", pill("Deshacer unificación.")],
      ["Edita la cotización y cambia el ", strong("cliente.")],
    ],
  });
