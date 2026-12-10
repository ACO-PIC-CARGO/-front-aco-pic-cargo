import { shallowRef } from "vue";
import type { Id } from "@/types/aduanaQuote";
import { latestRequestTracker } from "@/utils/latestRequest";
import { hasFailed, rowsOf } from "@/utils/request";
import {
  consolidateQuotes,
  getQuotePair,
  listQuotePairs,
  undoQuoteConsolidation,
  type ConsolidationCandidate,
  type QuotePair,
  type QuoteSide,
} from "./quoteConsolidationApi";

/** The server's own copy, to show as a success or as the reason of a refusal. */
export interface ConsolidationOutcome {
  ok: boolean;
  message: string;
}

const outcomeOf = (answer: { estadoflag: boolean; mensaje: string }): ConsolidationOutcome => ({
  ok: answer.estadoflag,
  message: answer.mensaje,
});

/** A pair stays as it is once either quote was sent; `sent` is this quote's own state while it has no pair. */
export const consolidationActions = (pair: QuotePair | null, access: { sent: boolean; canChange: boolean }) => ({
  canConsolidate: !pair && access.canChange && !access.sent,
  canUndo: Boolean(pair) && access.canChange && !pair?.sent,
});

export const isDraftCandidate = (candidate: ConsolidationCandidate) => candidate.is_complete === false;

/** The other quote of the pair, as seen from `side`: its team, code, list screen and route. */
export const otherQuoteOf = (side: QuoteSide, pair: QuotePair) =>
  side === "pricing"
    ? {
        team: "Aduanas",
        code: pair.aduana_code,
        list: "aduanaQuoteList",
        to: { name: "aduanaQuoteView", params: { quoteId: pair.aduana_quote_id } },
      }
    : {
        team: "Pricing",
        code: pair.pricing_code,
        list: "lstQuote",
        to: { name: "verQuote", params: { id: pair.pricing_quote_id } },
      };

export function useQuoteConsolidation(side: QuoteSide, quoteId: () => Id) {
  const pair = shallowRef<QuotePair | null>(null);
  const loading = shallowRef(false);
  const track = latestRequestTracker();

  async function load() {
    const isLatest = track();
    loading.value = true;
    const answer = await getQuotePair(side, quoteId());
    if (!isLatest()) return;
    loading.value = false;
    if (!hasFailed(answer)) pair.value = rowsOf(answer)[0] ?? null;
  }

  async function consolidate(otherId: Id): Promise<ConsolidationOutcome> {
    const answer = side === "pricing" ? await consolidateQuotes(quoteId(), otherId) : await consolidateQuotes(otherId, quoteId());
    if (answer.estadoflag) await load();
    return outcomeOf(answer);
  }

  async function undo(): Promise<ConsolidationOutcome> {
    const answer = await undoQuoteConsolidation(side, quoteId());
    if (answer.estadoflag) pair.value = null;
    return outcomeOf(answer);
  }

  return { pair, loading, load, consolidate, undo };
}

export function useQuoteConsolidationPairs(side: QuoteSide) {
  const pairs = shallowRef(new Map<string, QuotePair>());
  const track = latestRequestTracker();
  const ownId = (pair: QuotePair) => (side === "pricing" ? pair.pricing_quote_id : pair.aduana_quote_id);

  async function load(ids: Id[]) {
    const isLatest = track();
    if (!ids.length) {
      pairs.value = new Map();
      return;
    }
    const answer = await listQuotePairs(side, ids);
    if (!isLatest() || hasFailed(answer)) return;
    pairs.value = new Map(rowsOf(answer).map((pair) => [String(ownId(pair)), pair]));
  }

  const pairOf = (id: Id): QuotePair | null => pairs.value.get(String(id)) ?? null;

  return { pairOf, load };
}
