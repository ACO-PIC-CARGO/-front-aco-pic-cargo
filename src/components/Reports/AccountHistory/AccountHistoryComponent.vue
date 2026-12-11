<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import Swal from "sweetalert2";
import { usePermissions } from "@/composables/usePermissions";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import router from "@/router";
import HistorySectionView from "./HistorySectionView.vue";
import { request } from "@/utils/request";
import { downloadExcel, downloadPdf } from "@/utils/pdfDownload";
import {
  HISTORY_LABELS,
  HISTORY_SCREENS,
  LINK_TARGETS,
  historyQuery,
  historySections,
  linkRoute,
  money,
  periodText,
  totalsSplit,
} from "./accountHistory";
import type { HistoryKind, HistoryLink, HistoryParty, HistoryPeriod, HistoryReport } from "./accountHistory";

const props = defineProps<{ kind: HistoryKind }>();

const labels = computed(() => HISTORY_LABELS[props.kind]);
const permissions = usePermissions();
const canExport = permissions.can(HISTORY_SCREENS[props.kind], "EXPORTAR");

// Ojo de cada cargo: abre en otra pestaña Control de Gastos o la cuenta por cobrar / pagar, si el usuario tiene acceso.
const canFollow = (link: HistoryLink | null) => !!link && permissions.canOpen(LINK_TARGETS[link.screen].menu);
function follow(link: HistoryLink) {
  window.open(router.resolve(linkRoute(link)).href, "_blank", "noopener");
}
const baseUrl = computed(() => `${import.meta.env.VITE_URL_MAIN}account_history/${props.kind}`);

// ---------- Paso 1: cliente / proveedor y periodo ----------
const parties = shallowRef<HistoryParty[]>([]);
const partyId = ref<number | null>(null);
const searchingParties = shallowRef(false);
const partiesMessage = shallowRef("Escribe el nombre o el documento para buscar.");
const from = ref<string | null>(null);
const to = ref<string | null>(null);

let partiesRequest = 0;
async function loadParties(search: string) {
  const current = ++partiesRequest;
  searchingParties.value = true;
  const answer = await request<HistoryParty>({ method: "get", url: `${baseUrl.value}/parties`, params: { search } });
  if (current !== partiesRequest) return;
  searchingParties.value = false;
  const selected = parties.value.find((party) => party.id === partyId.value);
  const found = answer.estadoflag ? answer.data : [];
  parties.value = selected && !found.some((party) => party.id === selected.id) ? [selected, ...found] : found;
  partiesMessage.value = answer.estadoflag ? "" : answer.mensaje ?? "No hay registros para mostrar.";
}
const searchParties = useDebouncedSearch((search: string) => loadParties(search), 350);

function onSearch(text: string | null) {
  const selected = parties.value.find((party) => party.id === partyId.value);
  if (selected && text === selected.name) return;
  searchingParties.value = true;
  searchParties(text ?? "");
}

function onFocus() {
  if (!parties.value.length) loadParties("");
}

const periodError = computed(() =>
  from.value && to.value && from.value > to.value ? "La fecha \"Desde\" no puede ser posterior a la fecha \"Hasta\"." : "",
);
const canGenerate = computed(() => !!partyId.value && !periodError.value);

// ---------- Reporte ----------
const report = shallowRef<HistoryReport | null>(null);
const reportPeriod = ref<HistoryPeriod>({ from: null, to: null });
const reportPartyId = ref<number | null>(null);
const generating = shallowRef(false);

async function generate() {
  if (!canGenerate.value || !partyId.value) return;
  generating.value = true;
  const period = { from: from.value || null, to: to.value || null };
  const answer = await request<HistoryReport>({
    method: "get",
    url: baseUrl.value,
    params: historyQuery(partyId.value, period),
  });
  generating.value = false;
  if (!answer.estadoflag || !answer.data[0]) {
    report.value = null;
    Swal.fire({ icon: answer.tipomensaje === "TMSGERR" ? "error" : "info", text: answer.mensaje });
    return;
  }
  report.value = answer.data[0];
  reportPeriod.value = period;
  reportPartyId.value = partyId.value;
}

// Embarques llegados / no llegados; cada parte pagina sus propias tablas.
const sections = computed(() => (report.value ? historySections(report.value) : []));

// Tarjetas de totales, cada una con su desglose llegados / no llegados.
const cards = computed(() => {
  const current = report.value;
  if (!current) return [];
  return [
    { field: "charged" as const, icon: "mdi-file-document-outline", label: labels.value.charged, total: current.total_charged },
    { field: "paid" as const, icon: "mdi-database-outline", label: labels.value.paid, total: current.total_paid },
    { field: "balance" as const, icon: "mdi-scale-balance", label: labels.value.balance, total: current.balance },
  ].map((card) => ({ ...card, split: totalsSplit(current, card.field) }));
});

const exportName = (extension: string) =>
  `${labels.value.title} - ${report.value?.party_name ?? ""}`.replace(/[\\/:*?"<>|]+/g, " ").trim() + `.${extension}`;

function exportConfig(format: "pdf" | "excel") {
  return {
    method: "get",
    url: `${baseUrl.value}/${format}`,
    params: historyQuery(reportPartyId.value as number, reportPeriod.value),
  };
}

const exportPdf = () => downloadPdf(exportConfig("pdf"), exportName("pdf"));
const exportExcel = () => downloadExcel(exportConfig("excel"), exportName("xlsx"));
</script>

<template>
  <div class="account-history pa-4">
    <div class="text-title-large font-weight-bold mb-3">
      {{ labels.title }}
    </div>

    <v-card
      border
      flat
      class="pa-4 mb-4"
    >
      <v-row density="compact">
        <v-col
          cols="12"
          md="5"
        >
          <v-autocomplete
            v-model="partyId"
            :items="parties"
            item-title="name"
            item-value="id"
            :label="labels.choose"
            :loading="searchingParties"
            :no-data-text="searchingParties ? 'Buscando…' : partiesMessage"
            placeholder="Escribe el nombre o el documento"
            no-filter
            clearable
            variant="outlined"
            density="compact"
            hide-details="auto"
            prepend-inner-icon="mdi-account-search-outline"
            @update:search="onSearch"
            @focus="onFocus"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item
                v-bind="itemProps"
                :subtitle="item.document || 'Sin documento'"
              />
            </template>
          </v-autocomplete>
        </v-col>
        <v-col
          cols="6"
          md="2"
        >
          <v-text-field
            v-model="from"
            type="date"
            label="Desde (opcional)"
            variant="outlined"
            density="compact"
            clearable
            hide-details="auto"
          />
        </v-col>
        <v-col
          cols="6"
          md="2"
        >
          <v-text-field
            v-model="to"
            type="date"
            label="Hasta (opcional)"
            variant="outlined"
            density="compact"
            clearable
            hide-details="auto"
            :error-messages="periodError"
          />
        </v-col>
        <v-col
          cols="12"
          md="3"
          class="d-flex align-start"
        >
          <v-btn
            color="primary"
            block
            :disabled="!canGenerate"
            :loading="generating"
            prepend-icon="mdi-file-chart-outline"
            @click="generate"
          >
            Generar reporte
          </v-btn>
        </v-col>
      </v-row>
      <div class="text-body-small text-medium-emphasis mt-2">
        Sin fechas se muestra todo el historial. Montos en dólares (USD).
      </div>
    </v-card>

    <v-card
      v-if="generating"
      border
      flat
      class="pa-6 text-center"
    >
      <v-progress-circular
        indeterminate
        color="primary"
        class="mb-3"
      />
      <div>Generando el estado de cuenta, un momento por favor…</div>
    </v-card>

    <template v-else-if="report">
      <div
        v-if="canExport"
        class="d-flex justify-end ga-2 mb-3"
      >
        <v-btn
          variant="outlined"
          color="red-darken-2"
          prepend-icon="mdi-file-pdf-box"
          @click="exportPdf"
        >
          Exportar PDF
        </v-btn>
        <v-btn
          variant="outlined"
          color="green-darken-2"
          prepend-icon="mdi-microsoft-excel"
          @click="exportExcel"
        >
          Exportar Excel
        </v-btn>
      </div>

      <v-card
        border
        flat
        class="statement pa-5"
      >
        <div class="statement-header">
          <div class="brand">
            <img
              v-if="report.company_logo"
              :src="report.company_logo"
              alt=""
              class="brand-logo"
            >
            <div>
              <div class="brand-name">
                {{ report.company_name }}
              </div>
              <div>RUC: {{ report.company_document }}</div>
            </div>
          </div>
          <div class="statement-title">
            <h2>ESTADO DE CUENTA HISTÓRICO</h2>
            <div class="party">
              {{ labels.party }}: {{ report.party_name }}
            </div>
            <div>{{ periodText(reportPeriod) }}</div>
          </div>
        </div>

        <v-row class="my-2">
          <v-col
            v-for="card in cards"
            :key="card.field"
            cols="12"
            md="4"
          >
            <div class="summary-card">
              <v-icon
                size="38"
                color="blue-grey-darken-2"
              >
                {{ card.icon }}
              </v-icon>
              <div class="flex-grow-1">
                <div>{{ card.label }}</div>
                <div
                  class="summary-value"
                  :class="{ pending: card.field === 'balance' }"
                >
                  USD {{ money(card.total) }}
                </div>
                <div class="summary-split">
                  <div>Embarques llegados: <b>USD {{ money(card.split.arrived) }}</b></div>
                  <div>Embarques no llegados: <b>USD {{ money(card.split.notArrived) }}</b></div>
                </div>
              </div>
            </div>
          </v-col>
        </v-row>

        <div
          v-if="!sections.length"
          class="text-center text-medium-emphasis pa-6"
        >
          No hay movimientos para mostrar.
        </div>
        <HistorySectionView
          v-for="section in sections"
          :key="String(section.arrived)"
          :kind="kind"
          :section="section"
          :period="reportPeriod"
          :can-follow="canFollow"
          @follow="follow"
        />
        <div class="text-body-small text-medium-emphasis mt-2">
          Los documentos en otra moneda se convierten a USD con el tipo de cambio registrado en cada documento.
        </div>
      </v-card>
    </template>
  </div>
</template>

<style scoped>
.statement {
  color: #1e293b;
}
.statement-header {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-right: 24px;
  border-right: 2px solid #1e293b;
}
.brand-logo {
  max-height: 56px;
  max-width: 120px;
  object-fit: contain;
}
.brand-name {
  font-size: 1.3rem;
  font-weight: 800;
}
.statement-title {
  flex: 1;
  text-align: center;
}
.statement-title h2 {
  font-size: 1.6rem;
  font-weight: 800;
  margin: 0;
}
.party {
  display: inline-block;
  margin: 4px 0;
  padding: 2px 16px;
  background: #e2e8f0;
  border-radius: 4px;
  font-weight: 700;
  font-size: 1.05rem;
}
.summary-card {
  display: flex;
  align-items: center;
  gap: 14px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 12px 18px;
  background: #f8fafc;
  height: 100%;
}
.summary-value {
  font-size: 1.4rem;
  font-weight: 800;
  color: #1e3a8a;
}
.summary-split {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid #e2e8f0;
  font-size: 0.82rem;
  color: #475569;
}
.summary-split b {
  color: #1e293b;
}
.pending {
  color: #b91c1c !important;
}
</style>
