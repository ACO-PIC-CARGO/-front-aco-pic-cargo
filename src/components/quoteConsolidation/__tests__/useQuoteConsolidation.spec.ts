import { beforeEach, expect, test, vi } from "vitest";
import { JSON_HEADERS, URL_MAIN, accepted, httpMock, rejected, respond } from "@/stores/__tests__/catalogHttp";
import { consolidationActions, isDraftCandidate, useQuoteConsolidation, useQuoteConsolidationPairs } from "../useQuoteConsolidation";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

const PAIR = { pricing_quote_id: 7, pricing_code: "123", aduana_quote_id: "40", aduana_code: "45-A", sent: false, send_stop: null, block: null };
const CONSOLIDATED = "Consolidamos la cotización de Pricing 123 con la de Aduanas 45-A.";
const UNDONE = "Deshicimos la consolidación. Las dos cotizaciones siguen por separado.";
const REFUSAL = "La cotización 123 ya está consolidada con la 45-A. Recarga y elige otra.";
const refused = (mensaje: string) => ({ estadoflag: false, mensaje, tipomensaje: "TMSGADV", data: [] });
const requests = () => httpMock.mock.calls.map(([config]) => `${config.method} ${config.url.slice(URL_MAIN.length)}`);

beforeEach(() => vi.resetAllMocks());

test("load keeps the pair of the quote", async () => {
  respond({ "quote_consolidation/pricing/7": accepted([PAIR]) });
  const consolidation = useQuoteConsolidation("pricing", () => 7);

  await consolidation.load();

  expect(consolidation.pair.value).toEqual(PAIR);
  expect(consolidation.loading.value).toBe(false);
});

test("a quote without a pair has none", async () => {
  respond({ "quote_consolidation/aduana/40": rejected() });
  const consolidation = useQuoteConsolidation("aduana", () => "40");

  await consolidation.load();

  expect(consolidation.pair.value).toBeNull();
});

test("a failed reload keeps the pair already shown", async () => {
  respond({ "quote_consolidation/pricing/7": accepted([PAIR]) });
  const consolidation = useQuoteConsolidation("pricing", () => 7);
  await consolidation.load();
  respond({ "quote_consolidation/pricing/7": new Error("offline") });

  await consolidation.load();

  expect(consolidation.pair.value).toEqual(PAIR);
});

test.each([
  ["pricing", 7, 40],
  ["aduana", 40, 7],
] as const)("consolidating from %s sends the Pricing id and the Aduanas id in their own fields", async (side, ownId, otherId) => {
  respond({ quote_consolidation: accepted([]), [`quote_consolidation/${side}/${ownId}`]: accepted([PAIR]) });
  const consolidation = useQuoteConsolidation(side, () => ownId);

  await consolidation.consolidate(otherId);

  expect(httpMock.mock.calls[0]![0]).toEqual({
    method: "post", url: `${URL_MAIN}quote_consolidation`, headers: JSON_HEADERS, data: { pricing_quote_id: 7, aduana_quote_id: 40 },
  });
});

test("a successful consolidation shows the new pair and answers the server's copy", async () => {
  respond({
    quote_consolidation: { ...accepted([]), mensaje: CONSOLIDATED },
    "quote_consolidation/pricing/7": accepted([PAIR]),
  });
  const consolidation = useQuoteConsolidation("pricing", () => 7);

  const outcome = await consolidation.consolidate(40);

  expect(outcome).toEqual({ ok: true, message: CONSOLIDATED });
  expect(consolidation.pair.value).toEqual(PAIR);
});

test("a refused consolidation answers the server's copy and keeps the state", async () => {
  respond({ quote_consolidation: refused(REFUSAL) });
  const consolidation = useQuoteConsolidation("pricing", () => 7);

  const outcome = await consolidation.consolidate(40);

  expect(outcome).toEqual({ ok: false, message: REFUSAL });
  expect(consolidation.pair.value).toBeNull();
  expect(requests()).toEqual(["post quote_consolidation"]);
});

test("undoing clears the pair", async () => {
  respond({ "quote_consolidation/pricing/7": accepted([PAIR]) });
  const consolidation = useQuoteConsolidation("pricing", () => 7);
  await consolidation.load();
  respond({ "quote_consolidation/pricing/7": { ...accepted([]), mensaje: UNDONE } });

  const outcome = await consolidation.undo();

  expect(httpMock.mock.lastCall![0].method).toBe("delete");
  expect(outcome).toEqual({ ok: true, message: UNDONE });
  expect(consolidation.pair.value).toBeNull();
});

test("a refused undo keeps the pair", async () => {
  respond({ "quote_consolidation/pricing/7": accepted([PAIR]) });
  const consolidation = useQuoteConsolidation("pricing", () => 7);
  await consolidation.load();
  respond({ "quote_consolidation/pricing/7": refused("No se puede deshacer: la cotización ya se envió a Operaciones o Tráfico. Revérsala primero desde Pricing.") });

  const outcome = await consolidation.undo();

  expect(outcome.ok).toBe(false);
  expect(consolidation.pair.value).toEqual(PAIR);
});

test("pairs of a page are read once per load and answered by id", async () => {
  respond({ "quote_consolidation/pricing": accepted([PAIR]) });
  const pairs = useQuoteConsolidationPairs("pricing");

  await pairs.load([7, 8, 9]);

  expect(httpMock).toHaveBeenCalledTimes(1);
  expect(httpMock.mock.calls[0]![0].params).toEqual({ ids: "7,8,9" });
  expect(pairs.pairOf(7)).toEqual(PAIR);
  expect(pairs.pairOf(8)).toBeNull();
});

test("an Aduanas page finds its pairs by the Aduanas id", async () => {
  respond({ "quote_consolidation/aduana": accepted([PAIR]) });
  const pairs = useQuoteConsolidationPairs("aduana");

  await pairs.load(["40", "41"]);

  expect(pairs.pairOf(40)).toEqual(PAIR);
  expect(pairs.pairOf("41")).toBeNull();
});

test("an empty page asks nothing and forgets the previous page", async () => {
  respond({ "quote_consolidation/pricing": accepted([PAIR]) });
  const pairs = useQuoteConsolidationPairs("pricing");
  await pairs.load([7]);

  await pairs.load([]);

  expect(httpMock).toHaveBeenCalledTimes(1);
  expect(pairs.pairOf(7)).toBeNull();
});

test("the answer of a page left behind does not replace the current page", async () => {
  let answerFirstPage!: (value: { data: unknown }) => void;
  httpMock
    .mockImplementationOnce(() => new Promise((resolve) => { answerFirstPage = resolve; }))
    .mockResolvedValueOnce({ data: rejected() });
  const pairs = useQuoteConsolidationPairs("pricing");

  const firstPage = pairs.load([7]);
  await pairs.load([8]);
  answerFirstPage({ data: accepted([PAIR]) });
  await firstPage;

  expect(pairs.pairOf(7)).toBeNull();
});

test.each([
  ["an unpaired quote someone may change", null, { sent: false, canChange: true }, { canConsolidate: true, canUndo: false }],
  ["an unpaired quote already sent", null, { sent: true, canChange: true }, { canConsolidate: false, canUndo: false }],
  ["an unpaired quote for a reader", null, { sent: false, canChange: false }, { canConsolidate: false, canUndo: false }],
  ["a pair not sent yet", PAIR, { sent: false, canChange: true }, { canConsolidate: false, canUndo: true }],
  ["a pair for a reader", PAIR, { sent: false, canChange: false }, { canConsolidate: false, canUndo: false }],
  ["a pair with either quote sent", { ...PAIR, sent: true }, { sent: false, canChange: true }, { canConsolidate: false, canUndo: false }],
])("%s offers the right actions", (_case, pair, access, actions) => {
  expect(consolidationActions(pair, access)).toEqual(actions);
});

test.each([
  ["an Aduanas quote still being filled in", false, true],
  ["a complete Aduanas quote", true, false],
  ["a Pricing quote, which comes without the flag", null, false],
])("%s is a draft candidate: %s -> %s", (_case, isComplete, draft) => {
  expect(isDraftCandidate({ id: 1, code: "1", created_on: "01/12/2026", status: "COTIZANDO", is_complete: isComplete })).toBe(draft);
});
