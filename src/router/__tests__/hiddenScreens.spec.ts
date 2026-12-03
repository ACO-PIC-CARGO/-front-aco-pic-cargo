import { expect, test } from "vitest";
import router from "@/router";

test("a typed address cannot open the customs regimes screen while its menu is hidden", () => {
  expect(router.resolve("/home/configuracion/aduanas/regimenes").name).not.toBe("aduanaRegimes");
});
