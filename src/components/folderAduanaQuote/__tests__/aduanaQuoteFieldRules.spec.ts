import { expect, test } from "vitest";
import { optionalWholeFrom, wholeFrom } from "@/components/folderAduanaQuote/aduanaQuoteFieldRules";

const MESSAGE = "Escribe un número entero.";

test.each([
  ["1", true],
  [12, true],
  ["2.5", MESSAGE],
  ["0", MESSAGE],
  ["", MESSAGE],
  [null, MESSAGE],
])("wholeFrom(1) on %j gives %j", (value, expected) => {
  expect(wholeFrom(1, MESSAGE)[0]!(value)).toBe(expected);
});

test.each([
  ["", true],
  [null, true],
  ["0", true],
  ["3.5", MESSAGE],
  ["-1", MESSAGE],
])("optionalWholeFrom(0) on %j gives %j", (value, expected) => {
  expect(optionalWholeFrom(0, MESSAGE)[0]!(value)).toBe(expected);
});
