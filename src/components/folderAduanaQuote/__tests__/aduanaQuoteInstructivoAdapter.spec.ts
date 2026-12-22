import { beforeEach, describe, expect, test } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { usePricingStore } from "@/stores/pricing";
import type { AduanaInstructivoData } from "@/types/aduanaQuote";
import { applyToPricingStore, pricingStateFromAduanaQuote } from "../aduanaQuoteInstructivoAdapter";
import { savedQuote } from "./savedQuoteFixture";

const notApproved: AduanaInstructivoData = {
  client_document: "20123456789",
  client_address: "Av. Siempre Viva 742",
  client_email: "compras@cliente.test",
  id_house: null,
  code_house: null,
  id_master: null,
  code_master: null,
  master_folder: null,
};

describe("the Aduanas quote as the Pricing instructivo reads it", () => {
  test("its route, cargo, people and client become the fields the instructivo reads", () => {
    const state = pricingStateFromAduanaQuote(savedQuote({ seller_id: 4 }), notApproved);

    expect(state.nro_quote).toBe("12-A");
    expect(state.datosPrincipales).toMatchObject({
      id: 50,
      nombre: "CLIENTE SA",
      idsentido: 1,
      idtipocarga: 2,
      id_shipment_subtype: 5,
      shipment_subtype: "INDIVIDUAL",
      idincoterms: 6,
      idorigen: 10,
      iddestino: 20,
      id_vendedor: 4,
      id_pricing: 9,
      id_proveedor: null,
      peso: 120.5,
      volumen: 1.5,
      descripcioncarga: "Repuestos",
      telefono: "+52999",
      url_folderonedrive: null,
    });
    expect(state.dataCliente).toEqual({
      id: 7,
      nombrecompleto: "CLIENTE SA",
      document: "20123456789",
      address: "Av. Siempre Viva 742",
      emailaddress: "compras@cliente.test",
    });
  });

  test("its Ad Valorem answer fills the instructivo's certificate of origin, as Pricing's does", () => {
    const captura = { id: 5, ruta: "uploads/sunat.pdf", name: "sunat.pdf" };
    const quote = savedQuote({ exonera_advalorem: true, partida_arancelaria: "8471.30", captura_advalorem: captura });

    expect(pricingStateFromAduanaQuote(quote, notApproved).datosPrincipales.advalorem).toEqual({ exonera: true, partida: "8471.30", captura });
  });

  test("a quote not approved yet has no expediente and keeps its draft", () => {
    const draft = { pasoActual: 3, grupoWhatsapp: "Importación" };

    const state = pricingStateFromAduanaQuote(savedQuote({ approved_at: null, instructivo: draft }), notApproved);

    expect(state).toMatchObject({ aprobadoflag: false, nro_exp: "" });
    expect(state.datosPrincipales.datosinstructivomanual).toEqual(draft);
  });

  test("an approved quote carries its expediente and the master's folder", () => {
    const state = pricingStateFromAduanaQuote(savedQuote({ approved_at: "2026-12-06T10:00:00Z" }), {
      ...notApproved,
      id_master: 3831,
      code_master: "2026-00042",
      master_folder: "https://onedrive.test/exp",
    });

    expect(state).toMatchObject({ aprobadoflag: true, nro_exp: "2026-00042" });
    expect(state.datosPrincipales.url_folderonedriveexp).toBe("https://onedrive.test/exp");
  });
});

describe("loading it into the Pricing store", () => {
  beforeEach(() => setActivePinia(createPinia()));

  test("marks the store as an Aduanas quote with no Pricing options left over", () => {
    const store = usePricingStore();
    store.opcionCostos = [{ id: 1, nro_propuesta: 1, listCostos: [], selected: true }] as never;

    applyToPricingStore(store, pricingStateFromAduanaQuote(savedQuote(), notApproved));

    expect(store.quoteKind).toBe("ADUANA_QUOTE");
    expect(store.id).toBe(50);
    expect(store.nro_quote).toBe("12-A");
    expect(store.opcionCostos).toEqual([]);
    expect(store.dataCliente.document).toBe("20123456789");
  });
});
