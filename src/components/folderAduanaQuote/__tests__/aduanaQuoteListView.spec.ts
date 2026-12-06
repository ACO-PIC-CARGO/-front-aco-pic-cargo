import { describe, expect, test } from "vitest";
import moment from "moment";
import { initialListDates, modalityShort, rowClassOf } from "../aduanaQuoteListView";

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

describe("the list row look, as Pricing's list", () => {
  test.each([
    [{ approved: true, status_code: 3 }, "t-green-approved"],
    [{ approved: false, status_code: 4 }, "t-green-approved"],
    [{ approved: false, status_code: 3 }, "t-red"],
    [{ approved: false, status_code: 5 }, "t-green"],
    [{ approved: false, status_code: 2 }, "t-black"],
  ])("a row %o is painted %s", (row, rowClass) => {
    expect(rowClassOf(row)).toBe(rowClass);
  });

  test.each([
    ["I", "Imp"],
    ["E", "Exp"],
    ["X", "X"],
  ])("the modality code %s reads %s", (code, label) => {
    expect(modalityShort(code)).toBe(label);
  });
});
