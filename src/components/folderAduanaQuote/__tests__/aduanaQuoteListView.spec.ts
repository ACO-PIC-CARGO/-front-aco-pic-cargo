import { expect, test } from "vitest";
import moment from "moment";
import { initialListDates } from "../aduanaQuoteListView";

const TODAY = moment("2026-12-04");

test("all quotes start on this month's creation dates", () => {
  expect(initialListDates("", TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-04" });
});

test("Solicitadas por Ventas starts on the requests of the last 30 days", () => {
  expect(initialListDates("pending_send", TODAY)).toEqual({ from: "2026-11-04", to: "2026-12-04" });
});

test("Observadas por Pricing starts on every quote still returned", () => {
  expect(initialListDates("returned", TODAY)).toEqual({ from: null, to: null });
});
