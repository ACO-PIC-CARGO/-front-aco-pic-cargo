<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import moment from "moment";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { usePricingStore } from "@/stores/pricing";
import { useShipmentSubtypeStore } from "@/stores/shipmentSubtype";
import type { EmpresaCotizacion } from "@/types/cotizacion";
import { withChosenOption } from "@/utils/selectOptions";
import { sessionSucursal } from "@/utils/sesion";
import { dayMonthYear, money } from "./aduanaQuoteFormat";
import { quotePreview, serviceRows, type PreviewCompany, type PreviewLine, type ReportType } from "./aduanaQuotePreview";
import AduanaQuoteReportTypeDialog from "./AduanaQuoteReportTypeDialog.vue";
import { filled } from "./aduanaQuoteQuantity";

const PERU_ISO = "9589";
// Bound instead of a static src, which Vite turns into an import that Vitest cannot load for an .svg.
const SUNAT_LOGO = "/img/svg/sunat.svg";

const open = defineModel<boolean>({ required: true });

const store = useAduanaQuoteStore();
const pricingStore = usePricingStore();
const subtypeStore = useShipmentSubtypeStore();
const page = shallowRef(1);
const reportType = shallowRef<ReportType | null>(null);
const company = shallowRef<PreviewCompany>({ name: "", logo: null, document: "", address: "", phone: "", peru: false });

const preview = computed(() =>
  quotePreview(store, {
    company: company.value,
    subtypes: withChosenOption(subtypeStore.subtypes, store.saved?.shipment_subtype_id, store.saved?.shipment_subtype),
    today: moment().format("YYYY-MM-DD"),
  }),
);
const option = computed(() => preview.value.options[page.value - 1] ?? null);
const rows = computed(() => (option.value && reportType.value ? serviceRows(option.value, reportType.value) : []));
const customs = computed(() => (company.value.peru ? "SUNAT" : "Aduana"));

const usd = (value: number) => `US$${money(value)}`;
const withUnit = (value: number, unit: string) => (value ? `${value} ${unit}` : "—");
const lineDetail = (line: PreviewLine) => (line.percent ? `${line.unitSale}%` : `${line.quantity} × ${usd(line.unitSale)}`);

/** Branch data as Pricing's preview reads it: the session branch first, then the branch record. */
async function loadCompany() {
  const branch = sessionSucursal();
  // Without the branch record the preview still shows what the session knows.
  await pricingStore.obtenerDatosEmpresa().catch(() => undefined);
  const record: EmpresaCotizacion = pricingStore.datosEmpresa[0] ?? {};
  company.value = {
    name: branch.trade_name || record.trade_name || record.business_name || "",
    logo: branch.logo || null,
    document: branch.document || record.document || "",
    address: branch.address || record.address || "",
    phone: branch.phone || record.phone || "",
    peru: String(record.iso_pais ?? branch.iso_pais) === PERU_ISO,
  };
}

watch(open, (opened) => {
  if (!opened) return;
  page.value = 1;
  reportType.value = null;
  loadCompany();
});
</script>

<template>
  <AduanaQuoteReportTypeDialog
    :open="open && !reportType"
    @choose="(type) => (reportType = type)"
    @cancel="open = false"
  />

  <v-dialog
    :model-value="open && reportType !== null"
    scrollable
    persistent
    max-width="80%"
    transition="dialog-transition"
  >
    <v-card>
      <v-card-title class="bg-indigo text-white my-0 py-0 d-flex align-center flex-wrap">
        PREVISUALIZACIÓN DE LA COTIZACIÓN - NO TIENE NINGÚN VALOR COMERCIAL
        <v-spacer />
        <v-btn
          variant="text"
          icon
          color="white"
          aria-label="Cerrar la previsualización"
          @click="open = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text>
        <p
          v-if="!option"
          class="text-center"
        >
          Esta cotización aún no tiene opciones para mostrar. Ingresa sus costos y marca al menos una opción en la comparativa.
        </p>
        <article
          v-else
          class="quote-sheet"
        >
          <header class="quote-header">
            <div class="quote-brand">
              <img
                v-if="company.logo"
                class="company-logo"
                :src="company.logo"
                alt="Logo de la empresa"
              >
              <div
                v-else
                class="company-name"
              >
                {{ company.name }}
              </div>
            </div>
            <div class="ship-banner" />
            <div class="quote-heading">
              <strong>Cotización N.º</strong>
              <span class="quote-number">{{ preview.number }}</span>
            </div>
          </header>

          <section
            class="quote-meta"
            aria-label="Datos de la cotización"
          >
            <div class="meta-column">
              <div class="meta-line">
                <v-icon icon="mdi-calendar-month" />
                <span><b>Fecha:</b> {{ dayMonthYear(preview.date) }}</span>
              </div>
              <div class="meta-line">
                <span><b>RUC:</b> {{ company.document }}</span>
              </div>
            </div>
            <div class="meta-column">
              <div class="meta-line">
                <v-icon icon="mdi-account" />
                <span><b>Cliente:</b> {{ preview.client }}</span>
              </div>
              <div
                v-if="preview.clientPhone"
                class="meta-line"
              >
                <v-icon icon="mdi-phone" />
                <span><b>Tel.:</b> {{ preview.clientPhone }}</span>
              </div>
              <div
                v-if="preview.seller"
                class="meta-line"
              >
                <v-icon icon="mdi-account-tie" />
                <span><b>Ejecutivo:</b> {{ preview.seller }}</span>
              </div>
            </div>
            <div class="meta-column">
              <div class="meta-line">
                <v-icon icon="mdi-calendar-check" />
                <span><b>Válida hasta:</b> {{ dayMonthYear(option.validUntil) }}</span>
              </div>
              <div
                v-if="filled(option.transitDays)"
                class="meta-line"
              >
                <v-icon icon="mdi-calendar-clock" />
                <span><b>Tiempo de tránsito:</b> {{ option.transitDays }} días</span>
              </div>
            </div>
          </section>

          <section class="shipment-card">
            <h2><v-icon icon="mdi-ferry" /> Datos de Embarque</h2>
            <div class="shipment-grid">
              <dl>
                <div>
                  <dt>Origen:</dt>
                  <dd>{{ preview.origin || "—" }}</dd>
                </div>
                <div>
                  <dt>Destino:</dt>
                  <dd>{{ preview.destination || "—" }}</dd>
                </div>
                <div>
                  <dt>Modalidad:</dt>
                  <dd>{{ preview.modality || "—" }}</dd>
                </div>
                <div>
                  <dt>Tipo de embarque:</dt>
                  <dd>{{ preview.shipment || "—" }}</dd>
                </div>
                <div v-if="preview.subtype">
                  <dt>Subtipo:</dt>
                  <dd>{{ preview.subtype }}</dd>
                </div>
                <div v-if="preview.goodsDescription">
                  <dt>Descripción de carga:</dt>
                  <dd>{{ preview.goodsDescription }}</dd>
                </div>
              </dl>
              <dl>
                <div>
                  <dt>Incoterms:</dt>
                  <dd>{{ preview.incoterm || "—" }}</dd>
                </div>
                <div v-if="preview.containers !== null">
                  <dt>Contenedores:</dt>
                  <dd>{{ preview.containers || "—" }}</dd>
                </div>
                <template v-else>
                  <div>
                    <dt>N.º de bultos:</dt>
                    <dd>{{ preview.packages || "—" }}</dd>
                  </div>
                  <div>
                    <dt>Peso:</dt>
                    <dd>{{ withUnit(preview.weightKg, "kg") }}</dd>
                  </div>
                  <div>
                    <dt>Volumen:</dt>
                    <dd>{{ withUnit(preview.volumeM3, "m³") }}</dd>
                  </div>
                </template>
                <div>
                  <dt>Valor de mercancía:</dt>
                  <dd class="merchandise-value">
                    {{ usd(preview.fob) }}
                  </dd>
                </div>
                <div>
                  <dt>Flete:</dt>
                  <dd>{{ usd(preview.freight) }}</dd>
                </div>
                <div>
                  <dt>Seguro:</dt>
                  <dd>{{ usd(preview.insurance) }}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section class="services-card">
            <div class="section-heading">
              <h2>
                <v-icon icon="mdi-warehouse" />
                Servicios de Aduana y Logística Local
              </h2>
              <strong v-if="reportType === 'TOTAL' && rows.length > 1">Total del servicio</strong>
              <strong v-else-if="reportType === 'DETALLE'">Monto</strong>
            </div>
            <template v-if="reportType === 'TOTAL'">
              <div
                v-for="row in rows"
                :key="row.name"
                class="total-service-row"
              >
                <v-icon
                  icon="mdi-check"
                  class="service-check"
                />
                <div class="total-service-description">
                  <strong>{{ row.name }}</strong>
                  <span>{{ row.concepts }}</span>
                </div>
                <strong
                  v-if="row.amount !== null"
                  class="service-amount"
                >{{ usd(row.amount) }}</strong>
              </div>
            </template>
            <template v-else>
              <div
                v-for="(row, rowIndex) in rows"
                :key="rowIndex"
                class="detail-service-row"
              >
                <span>
                  {{ row.name }}
                  <small
                    v-if="row.detail"
                    class="line-quantity"
                  >
                    {{ lineDetail(row.detail) }}
                  </small>
                </span>
                <strong v-if="row.amount !== null">{{ usd(row.amount) }}</strong>
              </div>
            </template>
            <div class="service-grand-total">
              <strong>Total servicios de {{ company.name }}</strong>
              <strong>{{ usd(option.sale) }}</strong>
            </div>
          </section>

          <section class="tax-summary">
            <div class="tax-details">
              <div class="tax-brand">
                <img
                  v-if="company.peru"
                  class="sunat-logo"
                  :src="SUNAT_LOGO"
                  alt="SUNAT"
                >
                <strong v-else>ADUANA</strong>
                <small>Impuesto a la Aduana</small>
              </div>
              <div class="tax-lines">
                <div
                  v-for="(tax, taxIndex) in option.taxes"
                  :key="taxIndex"
                >
                  <span>
                    {{ tax.name }}
                    <small class="tax-formula">{{ tax.formula }}</small>
                  </span>
                  <strong>{{ usd(tax.amount) }}</strong>
                </div>
                <div
                  v-if="!option.taxes.length"
                  class="empty-tax"
                >
                  Sin impuestos aduaneros
                </div>
              </div>
            </div>
            <div class="tax-total">
              <span>Total Impuestos</span>
              <strong>{{ usd(option.goodsTaxes) }}</strong>
            </div>
          </section>

          <section
            v-if="option.conceptTaxes !== 0"
            class="igv-bar"
          >
            <span class="percent-mark">%</span>
            <strong>Impuestos sobre Servicios Logísticos</strong>
            <strong class="igv-amount">{{ usd(option.conceptTaxes) }}</strong>
          </section>

          <section class="quotation-total">
            <div class="quotation-total-icon">
              <v-icon icon="mdi-package-variant-closed" />
            </div>
            <div class="quotation-total-label">
              <strong>Total Servicios {{ company.name }} +</strong>
              <strong class="tax-caption">Impuestos a {{ customs }}</strong>
            </div>
            <strong class="quotation-total-amount">{{ usd(option.total) }}</strong>
          </section>

          <section
            v-if="preview.notes.INCLUDES.length"
            class="notes-card included-card"
          >
            <div class="notes-title">
              <span class="notes-icon"><v-icon icon="mdi-check" /></span>
              <h2>Servicios Incluidos</h2>
            </div>
            <ul>
              <li
                v-for="(note, noteIndex) in preview.notes.INCLUDES"
                :key="noteIndex"
              >
                {{ note }}
              </li>
            </ul>
          </section>

          <section
            v-if="preview.notes.EXCLUDES.length"
            class="notes-card excluded-card"
          >
            <div class="notes-title">
              <span class="notes-icon"><v-icon icon="mdi-cancel" /></span>
              <h2>No Incluye</h2>
            </div>
            <ul>
              <li
                v-for="(note, noteIndex) in preview.notes.EXCLUDES"
                :key="noteIndex"
              >
                {{ note }}
              </li>
            </ul>
          </section>

          <section
            v-if="preview.notes.MAIN.length"
            class="notes-card important-card"
          >
            <div class="notes-title">
              <span class="notes-icon"><v-icon icon="mdi-information" /></span>
              <h2>Notas Importantes</h2>
            </div>
            <ul>
              <li
                v-for="(note, noteIndex) in preview.notes.MAIN"
                :key="noteIndex"
              >
                {{ note }}
              </li>
            </ul>
          </section>

          <footer class="quote-footer">
            <strong>{{ company.name }}</strong>
            <span><v-icon icon="mdi-map-marker" /> {{ company.address }}</span>
            <span><v-icon icon="mdi-phone" /> Tel.: {{ company.phone }}</span>
          </footer>
        </article>
      </v-card-text>
      <v-card-actions>
        <div class="text-center">
          <v-pagination
            v-model="page"
            :length="preview.options.length"
            rounded
          />
        </div>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.quote-sheet {
  --navy: #102b52;
  --blue: #078bca;
  --line: #c9d8e6;
  width: min(100%, 760px);
  margin: 0 auto;
  padding: 22px 24px 14px;
  color: #0e1e37;
  background-color: #fff;
  background-image: url("/img/no_valid.jpg");
  background-position: center top;
  background-repeat: repeat-y;
  background-size: 100% auto;
  border: 1px solid #dce5ed;
  border-radius: 12px;
  box-shadow: 0 4px 18px rgb(22 53 89 / 10%);
  font-family: Arial, Helvetica, sans-serif;
  font-size: 13px;
}

.quote-header {
  position: relative;
  display: flex;
  min-height: 184px;
  align-items: flex-start;
  overflow: hidden;
}

.quote-brand {
  position: relative;
  z-index: 1;
  display: flex;
  width: 45%;
  min-height: 90px;
  align-items: flex-start;
  padding-top: 10px;
}

.company-logo {
  max-width: 350px;
  max-height: 88px;
  object-fit: contain;
  object-position: left top;
}

.company-name {
  color: var(--navy);
  font-size: 22px;
  font-weight: 800;
  text-transform: uppercase;
}

.ship-banner {
  position: absolute;
  top: -15px;
  right: -24px;
  width: 64%;
  height: 194px;
  background-image: linear-gradient(90deg, #fff 0%, rgb(255 255 255 / 5%) 30%), url("/img/jpg/barco_pic-cargo.jpg");
  background-position: center, center 46%;
  background-size: cover;
  clip-path: ellipse(77% 75% at 73% 24%);
}

.quote-heading {
  position: absolute;
  z-index: 1;
  top: 116px;
  left: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--navy);
  font-size: 21px;
}

.quote-number {
  padding: 5px 18px;
  color: #fff;
  background: linear-gradient(100deg, #159ed4, #09508d);
  border-radius: 24px;
  font-size: 21px;
  font-weight: 800;
}

.quote-meta {
  display: grid;
  min-height: 58px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: stretch;
  padding: 4px 0 10px;
  border-bottom: 1px solid var(--line);
  color: var(--navy);
}

.meta-column {
  display: grid;
  align-content: center;
  gap: 3px;
  min-width: 0;
  padding: 0 12px;
}

.meta-column + .meta-column {
  border-left: 1px solid var(--navy);
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  line-height: 1.25;
}

.meta-line .v-icon {
  flex: 0 0 auto;
  color: #0876b5;
}

.shipment-card,
.services-card,
.notes-card {
  overflow: hidden;
  margin-top: 12px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: linear-gradient(110deg, #fff, #f3f8fd);
}

.shipment-card h2,
.section-heading {
  display: flex;
  min-height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding: 5px 14px;
  color: var(--navy);
  background: linear-gradient(90deg, #d6ebfb, #c0def4);
  font-size: 16px;
}

.shipment-card h2 {
  justify-content: flex-start;
}

.shipment-card h2 .v-icon,
.section-heading h2 .v-icon {
  margin-right: 7px;
  color: #087bb7;
}

.shipment-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 10px 15px 11px;
}

.shipment-grid dl {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0 14px 0 0;
}

.shipment-grid dl + dl {
  padding-left: 18px;
  border-left: 1px solid #9db1c4;
}

.shipment-grid dl > div {
  display: grid;
  grid-template-columns: minmax(128px, 42%) 1fr;
  gap: 7px;
}

.shipment-grid dt {
  font-weight: 700;
}

.shipment-grid dd {
  margin: 0;
}

.merchandise-value {
  font-weight: 800;
}

.section-heading h2 {
  display: flex;
  align-items: center;
  margin: 0;
  font-size: 16px;
}

.section-heading > strong {
  white-space: nowrap;
}

.detail-service-row,
.total-service-row {
  display: flex;
  min-height: 23px;
  align-items: center;
  gap: 10px;
  padding: 2px 14px;
  border-bottom: 1px solid #d7e0e8;
}

.detail-service-row {
  justify-content: space-between;
}

.detail-service-row strong,
.service-amount {
  white-space: nowrap;
}

.line-quantity {
  margin-left: 6px;
  color: #607387;
  font-size: 11px;
}

.total-service-row {
  min-height: 43px;
}

.service-check {
  flex: 0 0 auto;
  color: #0788c9;
}

.total-service-description {
  display: grid;
  flex: 1;
  gap: 1px;
  min-width: 0;
}

.total-service-description strong {
  font-size: 14px;
}

.total-service-description span {
  font-size: 11px;
}

.service-amount {
  padding-left: 10px;
  border-left: 1px solid #9db1c4;
  font-size: 16px;
}

.service-grand-total {
  display: flex;
  min-height: 35px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 15px;
  color: var(--navy);
  background: linear-gradient(90deg, #d6ebfb, #c0def4);
  font-size: 16px;
}

.tax-summary {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(180px, 1fr);
  gap: 12px;
  margin-top: 12px;
}

.tax-details,
.tax-total {
  display: flex;
  min-height: 74px;
  align-items: center;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: linear-gradient(110deg, #fff, #edf5fd);
}

.tax-brand {
  display: flex;
  width: 42%;
  min-width: 125px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  align-self: stretch;
  padding: 5px 9px;
  border-right: 1px solid #899eb3;
  color: #087bb7;
}

.tax-brand strong {
  font-size: 21px;
  letter-spacing: 1px;
}

.sunat-logo {
  width: 120px;
  height: 48px;
  object-fit: contain;
}

.tax-brand small {
  color: #111;
  font-size: 10px;
}

.tax-lines {
  display: grid;
  flex: 1;
  gap: 2px;
  padding: 7px 10px;
}

.tax-lines > div:not(.empty-tax) {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid #e1e8ef;
}

.tax-formula {
  display: block;
  color: #607387;
  font-size: 10px;
}

.empty-tax {
  color: #607387;
  text-align: center;
}

.tax-total {
  flex-direction: column;
  justify-content: center;
  padding: 10px;
  color: var(--navy);
  text-align: center;
  background: linear-gradient(110deg, #eaf5fd, #dcecfb);
}

.tax-total strong {
  font-size: 22px;
}

.igv-bar {
  display: flex;
  min-height: 39px;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding: 5px 13px;
  border: 1px solid var(--line);
  border-radius: 22px;
  color: var(--navy);
  background: linear-gradient(90deg, #f5faff, #e4f1fb);
}

.percent-mark {
  display: grid;
  width: 27px;
  height: 27px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: #078bca;
  font-weight: 800;
}

.igv-amount {
  margin-left: auto;
  white-space: nowrap;
}

.quotation-total {
  display: grid;
  min-height: 72px;
  grid-template-columns: 78px 1fr auto;
  align-items: center;
  gap: 18px;
  margin: 10px -5px 0;
  padding: 8px 20px;
  border-radius: 17px;
  color: #fff;
  background: linear-gradient(105deg, #078bc7, #07518a);
}

.quotation-total-icon {
  display: grid;
  height: 52px;
  place-items: center;
  border-right: 2px solid rgb(255 255 255 / 90%);
}

.quotation-total-icon .v-icon {
  font-size: 40px;
}

.quotation-total-label {
  display: grid;
  gap: 0;
  text-transform: uppercase;
}

.quotation-total-label strong {
  font-size: 20px;
  line-height: 1.15;
}

.quotation-total-label .tax-caption {
  color: #ffdf36;
}

.quotation-total-amount {
  padding-left: 18px;
  border-left: 1px solid rgb(255 255 255 / 80%);
  font-size: 34px;
  white-space: nowrap;
}

.notes-card {
  display: grid;
  grid-template-columns: minmax(190px, 34%) 1fr;
  align-items: center;
  padding: 9px 13px;
}

.notes-title {
  display: flex;
  align-items: center;
  gap: 10px;
  align-self: stretch;
  border-right: 1px solid #9db1c4;
}

.notes-title h2 {
  margin: 0;
  color: var(--navy);
  font-size: 17px;
}

.notes-icon {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: #078bca;
}

.excluded-card .notes-icon {
  color: #d72d4b;
  background: transparent;
  border: 3px solid #d72d4b;
}

.notes-card ul {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 22px;
  row-gap: 2px;
  margin: 0;
  padding: 0 5px 0 25px;
}

.notes-card li {
  padding-left: 1px;
  line-height: 1.25;
}

.important-card ul {
  grid-template-columns: 1fr;
}

.quote-footer {
  display: flex;
  min-height: 39px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  padding: 7px 5px 0;
  border-top: 2px solid #1674ad;
  color: var(--navy);
}

.quote-footer > span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.quote-footer .v-icon {
  color: #07558b;
  font-size: 17px;
}

@media (max-width: 680px) {
  .quote-sheet {
    padding: 14px 12px 10px;
  }

  .quote-brand {
    width: 55%;
  }

  .company-logo {
    max-width: 230px;
    max-height: 74px;
  }

  .ship-banner {
    top: -10px;
    right: -12px;
    width: 66%;
    height: 150px;
  }

  .quote-heading {
    top: 100px;
    left: 0;
    font-size: 16px;
  }

  .quote-number {
    padding: 4px 11px;
    font-size: 17px;
  }

  .quote-meta {
    grid-template-columns: 1fr;
    padding: 0;
  }

  .meta-column {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 6px 0;
  }

  .meta-column + .meta-column {
    border-top: 1px solid var(--line);
    border-left: 0;
  }

  .shipment-grid {
    gap: 8px;
    padding-right: 8px;
    padding-left: 8px;
  }

  .shipment-grid dl {
    padding-right: 7px;
  }

  .shipment-grid dl + dl {
    padding-left: 9px;
  }

  .shipment-grid dl > div {
    grid-template-columns: 1fr;
    gap: 1px;
  }

  .section-heading {
    padding-right: 8px;
    padding-left: 8px;
    font-size: 13px;
  }

  .section-heading h2 {
    font-size: 13px;
  }

  .notes-card {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .notes-title {
    min-height: 34px;
    border-right: 0;
    border-bottom: 1px solid #9db1c4;
  }

  .notes-card ul {
    padding-left: 20px;
  }

  .tax-summary {
    grid-template-columns: 1fr;
  }

  .tax-details {
    min-height: 82px;
  }

  .tax-total {
    min-height: 63px;
  }

  .igv-bar {
    flex-wrap: wrap;
    border-radius: 12px;
  }

  .igv-amount {
    width: 100%;
    text-align: right;
  }

  .quotation-total {
    grid-template-columns: 48px 1fr auto;
    gap: 9px;
    padding-right: 10px;
    padding-left: 10px;
  }

  .quotation-total-icon {
    height: 42px;
  }

  .quotation-total-icon .v-icon {
    font-size: 30px;
  }

  .quotation-total-label strong {
    font-size: 14px;
  }

  .quotation-total-amount {
    padding-left: 9px;
    font-size: 20px;
  }

  .quote-footer {
    flex-wrap: wrap;
    justify-content: flex-start;
  }
}
</style>
