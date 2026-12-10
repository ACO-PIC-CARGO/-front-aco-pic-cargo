import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import AccountHistoryComponent from "@/components/Reports/AccountHistory/AccountHistoryComponent.vue";
import { accepted, httpMock, rejected, respond } from "@/stores/__tests__/catalogHttp";
import type { HistoryReport } from "@/components/Reports/AccountHistory/accountHistory";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), resolve: vi.fn((to: { name: string }) => ({ href: `/#/${to.name}` })) } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({}), close: vi.fn(), showLoading: vi.fn() } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(window, "visualViewport", {
  value: { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} },
  configurable: true,
});

const REPORT: HistoryReport = {
  company_name: "PIC LOGISTICA SAC",
  company_document: "20609852861",
  company_logo: null,
  party_name: "Comercial ABC S.A.C.",
  party_document: "20111111111",
  opening_balance: 0,
  total_charged: 3000,
  total_paid: 1800,
  balance: 1200,
  movements: [
    { kind: "CHARGE", link: { screen: "CONTROL", id: 31, branch_id: 1 }, date: "2026-12-01", concept: "Factura F001-101", detail: null, charge: 1000, payment: 0, balance: 1000, applications: [], arrived: true },
    { kind: "CHARGE", link: { screen: "RECEIVABLE", id: 9 }, date: "2026-12-02", concept: "Factura F001-102", detail: null, charge: 2000, payment: 0, balance: 3000, applications: [], arrived: true },
    {
      kind: "PAYMENT",
      link: null,
      date: "2026-12-05",
      concept: "Abono N° 1",
      detail: "Operación N° 008526",
      charge: 0,
      payment: 1800,
      balance: 1200,
      applications: [
        { code: "F001-101", amount: 1000 },
        { code: "F001-102", amount: 800 },
      ],
      arrived: true,
    },
  ],
  documents: [
    { code: "F001-101", link: { screen: "CONTROL", id: 31, branch_id: 1 }, date: "2026-12-01", detail: "", amount: 1000, applied: 1000, pending: 0, status: "Cancelada", arrived: true },
    { code: "F001-102", link: { screen: "RECEIVABLE", id: 9 }, date: "2026-12-02", detail: "", amount: 2000, applied: 800, pending: 1200, status: "Parcial", arrived: true },
  ],
  sections: [{ arrived: true, opening: 0, charged: 3000, paid: 1800, balance: 1200 }],
};

let wrapper: VueWrapper | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, id: 1 }]));
});
afterEach(() => wrapper?.unmount());

async function mountWith(actions: string[], others: { route: string; actions: string[] }[] = []) {
  sessionStorage.setItem(
    "permissions",
    JSON.stringify({
      screens: [{ route: "clientAccountHistory", actions }, ...others],
      controlled: ["clientAccountHistory", "listControlGastos", "moduleAccountReceivable", "listBankCxC"],
    }),
  );
  wrapper = mount(AccountHistoryComponent, {
    props: { kind: "client" },
    global: { plugins: [createVuetify({ components, directives })] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

async function generateFor(view: VueWrapper) {
  (view.vm as unknown as { partyId: number }).partyId = 7;
  await flushPromises();
  const button = view.findAll("button").find((item) => item.text().includes("Generar reporte"))!;
  await button.trigger("click");
  await flushPromises();
}

test("generating paints the statement with the payment applied to each invoice", async () => {
  respond({ "account_history/client": accepted([REPORT]) });
  const view = await mountWith(["VER", "EXPORTAR"]);

  await generateFor(view);

  const text = view.text();
  expect(httpMock).toHaveBeenCalledWith(expect.objectContaining({ params: { entitie_id: 7 } }));
  expect(text).toContain("Cliente: Comercial ABC S.A.C.");
  expect(text).toContain("Total Facturado");
  expect(text).toContain("USD 1,200.00");
  expect(text).toContain("F001-101:");
  expect(text).toContain("1,000.00");
  expect(text).toContain("Resumen por Factura");
  expect(text).toContain("Parcial");
  expect(text).toContain("Exportar PDF");
  expect(text).toContain("Exportar Excel");
});

test("without Exportar the statement shows but offers no export", async () => {
  respond({ "account_history/client": accepted([REPORT]) });
  const view = await mountWith(["VER"]);

  await generateFor(view);

  expect(view.text()).toContain("Resumen por Factura");
  expect(view.text()).not.toContain("Exportar PDF");
});

test("a client without movements shows the message and no statement", async () => {
  respond({ "account_history/client": rejected("El cliente no tiene cargos ni abonos registrados.") });
  const view = await mountWith(["VER", "EXPORTAR"]);

  await generateFor(view);

  await vi.waitFor(() =>
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: "El cliente no tiene cargos ni abonos registrados." })),
  );
  expect(view.text()).not.toContain("Resumen por Factura");
});

test("the button stays disabled until a client is chosen", async () => {
  const view = await mountWith(["VER"]);

  const button = view.findAll("button").find((item) => item.text().includes("Generar reporte"))!;
  expect(button.attributes("disabled")).toBeDefined();
});

test("the eye of a charge opens its Control de Gastos in a new tab, only with access to that screen", async () => {
  respond({ "account_history/client": accepted([REPORT]) });
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const view = await mountWith(["VER"], [{ route: "listControlGastos", actions: ["VER"] }]);

  await generateFor(view);

  const eyes = view.findAll('button[aria-label="Ver en Control de Gastos"]');
  expect(eyes).toHaveLength(2);
  expect(view.findAll('button[aria-label="Ver la cuenta por cobrar"]')).toHaveLength(0);
  await eyes[0]!.trigger("click");
  expect(open).toHaveBeenCalledWith("/#/verControlGasto", "_blank", "noopener");
  open.mockRestore();
});

const manyCharges = (count: number): HistoryReport => ({
  ...REPORT,
  movements: Array.from({ length: count }, (_, index) => ({
    kind: "CHARGE" as const,
    link: null,
    date: "2026-12-01",
    concept: `Cargo ${index + 1} del mes`,
    detail: null,
    charge: 1,
    payment: 0,
    balance: index + 1,
    applications: [],
    arrived: true,
  })),
});

test("the statement shows 10 movements per page by default and all of them with Todo", async () => {
  respond({ "account_history/client": accepted([manyCharges(23)]) });
  const view = await mountWith(["VER"]);

  await generateFor(view);

  expect(view.text()).toContain("Cargo 10 del mes");
  expect(view.text()).not.toContain("Cargo 11 del mes");
  expect(view.text()).toContain("1–10 de 23");

  const pager = view.findAllComponents({ name: "HistoryPager" })[0]!;
  pager.vm.$emit("update:size", -1);
  await flushPromises();

  expect(view.text()).toContain("Cargo 23 del mes");
});

test("the eye of a payment opens it in Bancos", async () => {
  const report = { ...REPORT, movements: REPORT.movements.map((movement) =>
    movement.kind === "PAYMENT" ? { ...movement, link: { screen: "INCOME" as const, id: 55 } } : movement) };
  respond({ "account_history/client": accepted([report]) });
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const view = await mountWith(["VER"], [{ route: "listBankCxC", actions: ["VER"] }]);

  await generateFor(view);
  await view.find('button[aria-label="Ver el abono en Bancos"]').trigger("click");

  expect(open).toHaveBeenCalledWith("/#/verPagosPorCliente", "_blank", "noopener");
  open.mockRestore();
});

test("the statement is split into arrived and not arrived shipments, each with its own totals", async () => {
  const report: HistoryReport = {
    ...REPORT,
    total_charged: 3500,
    balance: 1700,
    movements: [
      ...REPORT.movements,
      { kind: "CHARGE", link: null, date: "2026-12-23", concept: "2026MBL01729 - Sin factura", detail: null, charge: 500, payment: 0, balance: 500, applications: [], arrived: false },
    ],
    documents: [
      ...REPORT.documents,
      { code: "2026MBL01729 - Sin factura", link: null, date: "2026-12-23", detail: "", amount: 500, applied: 0, pending: 500, status: "Pendiente", arrived: false },
    ],
    sections: [
      { arrived: true, opening: 0, charged: 3000, paid: 1800, balance: 1200 },
      { arrived: false, opening: 0, charged: 500, paid: 0, balance: 500 },
    ],
  };
  respond({ "account_history/client": accepted([report]) });
  const view = await mountWith(["VER"]);

  await generateFor(view);

  const cards = view.findAll(".summary-card");
  expect(cards[0]!.text()).toContain("Embarques llegados: USD 3,000.00");
  expect(cards[0]!.text()).toContain("Embarques no llegados: USD 500.00");
  expect(cards[2]!.text()).toContain("Embarques no llegados: USD 500.00");

  const parts = view.findAll(".history-section");
  expect(parts).toHaveLength(2);
  expect(parts[0]!.text()).toContain("Embarques llegados");
  expect(parts[0]!.text()).not.toContain("2026MBL01729");
  expect(parts[1]!.text()).toContain("Embarques no llegados");
  expect(parts[1]!.text()).toContain("2026MBL01729");
  expect(parts[1]!.text()).toContain("Sin factura");
  expect(parts[1]!.text()).toContain("Saldo Pendiente: USD 500.00");
});
