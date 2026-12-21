import { chromium } from "playwright";
import fs from "fs";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
await page.route("http://localhost:9200/**", (route) => route.fulfill({ json: { estadoflag: true, statusBol: true, data: [] } }));
await page.addInitScript(() => {
  sessionStorage.setItem("auth-token", "x");
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, users: 22, id: 22 }]));
});
await page.goto("http://localhost:5199/home/gerencia/alertas-enviadas", { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "FILTRAR" }).click();
await page.waitForTimeout(1000);
const modo = process.argv[2] ?? "antes";
const data = await page.evaluate(async (modo) => {
  const { toPng } = await import("/node_modules/html-to-image/es/index.js");
  const nodo = document.querySelector(".v-navigation-drawer__content") ?? document.querySelector(".v-navigation-drawer--right");
  if (modo === "antes") return await toPng(document.querySelector(".v-navigation-drawer--right"), { pixelRatio: 1, cacheBust: true, backgroundColor: "#fff" });
  const mod = await import("/src/composables/useAlertaRegistro.ts");
  const blob = await mod.capturar(document.querySelector(".v-navigation-drawer--right"));
  return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
}, modo);
fs.writeFileSync(`cap-${modo}.png`, Buffer.from(String(data).split(",")[1], "base64"));
await browser.close();
