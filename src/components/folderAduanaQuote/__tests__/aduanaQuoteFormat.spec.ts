import { describe, expect, test } from "vitest";
import { profitColor } from "@/components/folderAduanaQuote/aduanaQuoteFormat";

describe("profitColor", () => {
  test.each([
    [0.01, "success"],
    [0, "red"],
    [-0.01, "error"],
  ])("a profit of %s paints the bar %s", (profit, color) => {
    expect(profitColor(profit)).toBe(color);
  });
});
