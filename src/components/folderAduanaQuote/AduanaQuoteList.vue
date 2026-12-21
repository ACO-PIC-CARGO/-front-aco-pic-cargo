<script setup lang="ts">
import { onMounted, ref, shallowRef, watch } from "vue";
import { useDisplay } from "vuetify";
import moment from "moment";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import LastCommentPill from "@/components/folderPricing/LastCommentPill.vue";
import QuotePriorityChip from "@/components/folderPricing/QuotePriorityChip.vue";
import QuoteConsolidationChip from "@/components/quoteConsolidation/QuoteConsolidationChip.vue";
import { useQuoteConsolidationPairs } from "@/components/quoteConsolidation/useQuoteConsolidation";
import { withLastMessage } from "@/components/folderPricing/quoteListActions";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import type { AduanaQuoteListRow, AduanaQuotePanelFilters, AduanaQuoteStatusCount, AduanaQuoteView, Id } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed } from "@/utils/request";
import AduanaCancelRequestDialog from "./AduanaCancelRequestDialog.vue";
import AduanaPricingRequestButton from "./AduanaPricingRequestButton.vue";
import AduanaQuoteFilterPanel from "./AduanaQuoteFilterPanel.vue";
import AduanaQuoteThread from "./AduanaQuoteThread.vue";
import AduanaReturnQuoteDialog from "./AduanaReturnQuoteDialog.vue";
import type { SentAduanaQuoteMessage } from "./aduanaQuoteFlowApi";
import { initialListDates, modalityShort, rowClassOf } from "./aduanaQuoteListView";

const props = withDefaults(defineProps<{ view?: AduanaQuoteView }>(), { view: "" });

interface ListHeader {
  title: string;
  key: string;
  sortable: false;
  align?: "start" | "end";
  minWidth?: string;
}

/** The columns of Pricing's quote list, in its order. */
const BASE_HEADERS: ListHeader[] = [
  { title: "", key: "actions", sortable: false },
  { title: "PRIORIDAD", key: "priority", sortable: false },
  { title: "FECHA CREACIÓN", key: "created_on", sortable: false },
  { title: "ESTATUS", key: "status", sortable: false },
  { title: "NÚMERO DE COTIZACIÓN", key: "number", sortable: false },
  { title: "EJECUTIVO PRICING", key: "pricing", sortable: false },
  { title: "EJECUTIVO VENTAS", key: "seller", sortable: false },
  { title: "CLIENTE", key: "client", sortable: false },
  { title: "TELÉFONO", key: "client_phone", sortable: false },
  { title: "SENTIDO", key: "modality_code", sortable: false },
  { title: "T. C.", key: "shipment_code", sortable: false },
  { title: "INCOTERMS", key: "incoterm", sortable: false },
  { title: "ORIGEN", key: "port_origin", sortable: false },
  { title: "DESTINO", key: "port_destination", sortable: false },
  { title: "MARKETING", key: "marketing", sortable: false },
];
const TAB_DATE_COLUMNS: Partial<Record<AduanaQuoteView, { after: string; column: ListHeader }>> = {
  pending_send: { after: "actions", column: { title: "ÚLTIMA SOLICITUD", key: "last_pricing_request_at", sortable: false } },
  returned: { after: "created_on", column: { title: "FECHA DE RETORNO A VENTAS", key: "returned_to_sales_at", sortable: false } },
};
const LAST_COMMENT: ListHeader = { title: "ÚLTIMO COMENTARIO", key: "last_message_body", sortable: false, minWidth: "300px" };
const NO_DATA_TEXTS: Record<AduanaQuoteView, string> = {
  "": "Aún no hay cotizaciones de aduana con estos filtros. Crea una con NUEVA COTIZACIÓN.",
  pending_send: "No hay cotizaciones pendientes en esas fechas. Amplía las fechas en el filtro.",
  returned: "No hay solicitudes retornadas a Ventas por corregir.",
};
const DATE_LABELS: Record<AduanaQuoteView, { by: string; from: string; to: string }> = {
  "": { by: "Fecha Creación", from: "Desde", to: "Hasta" },
  pending_send: { by: "Fecha Solicitud", from: "Desde", to: "Hasta" },
  returned: { by: "Fecha Retorno", from: "Desde", to: "Hasta" },
};

/** The tabs hide the status, as Pricing does, and show their own date and the last comment. */
function headersFor(view: AduanaQuoteView): ListHeader[] {
  if (!view) return BASE_HEADERS;
  const headers = BASE_HEADERS.filter((header) => header.key !== "status");
  const dateColumn = TAB_DATE_COLUMNS[view];
  if (dateColumn) headers.splice(headers.findIndex((header) => header.key === dateColumn.after) + 1, 0, dateColumn.column);
  return [...headers, LAST_COMMENT];
}

const emptyPanel = (): AduanaQuotePanelFilters => ({
  client_id: null,
  marketing_id: null,
  status_id: null,
  pricing_user_id: null,
  seller_id: null,
  modality_id: null,
  shipment_id: null,
  incoterm_id: null,
});

const store = useAduanaQuoteStore();
const consolidationPairs = useQuoteConsolidationPairs("aduana");
const appStore = useAppStore();
const { smAndDown } = useDisplay();
const { can } = usePermissions();
const canCreate = can("aduanaQuoteNew", "NUEVO");
const canEdit = can("aduanaQuoteList", "MODIFICAR");
const headers = headersFor(props.view);
const dateLabels = DATE_LABELS[props.view];
const dates = initialListDates(props.view);

const from = shallowRef<string | null>(dates.from);
const to = shallowRef<string | null>(dates.to);
const panel = ref<AduanaQuotePanelFilters>(emptyPanel());
const panelOpen = shallowRef(false);
const search = shallowRef("");
const page = shallowRef(1);
const itemsPerPage = shallowRef(25);
const rows = ref<AduanaQuoteListRow[]>([]);
const summary = ref<AduanaQuoteStatusCount[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);
const expanded = ref<string[]>([]);
const returningQuoteId = shallowRef<Id | null>(null);
const cancellingQuoteId = shallowRef<Id | null>(null);

const currentFilters = () => ({
  view: props.view,
  from: from.value,
  to: to.value,
  status_id: panel.value.status_id,
  search: search.value ?? "",
  page: page.value,
  itemsPerPage: itemsPerPage.value,
  panel: panel.value,
});

async function load() {
  loading.value = true;
  const [answer, counts] = await Promise.all([store.list(currentFilters()), store.statusSummary(currentFilters())]);
  loading.value = false;
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar las cotizaciones", text: answer.mensaje });
  rows.value = answer.estadoflag ? answer.data : [];
  void consolidationPairs.load(rows.value.map((row) => row.id));
  total.value = Number(rows.value[0]?.total_count ?? 0);
  summary.value = counts.estadoflag ? counts.data : [];
}

function onOptions(options: { page: number; itemsPerPage: number }) {
  page.value = options.page;
  itemsPerPage.value = options.itemsPerPage;
  load();
}

function applyFilters() {
  page.value = 1;
  load();
}

function filterByStatus(statusId: Id) {
  panel.value = { ...panel.value, status_id: statusId };
  applyFilters();
}

function applyPanel(filters: AduanaQuotePanelFilters, panelFrom: string | null, panelTo: string | null) {
  panel.value = filters;
  if (!props.view) {
    from.value = panelFrom;
    to.value = panelTo;
  }
  applyFilters();
}

function clearFilters() {
  panel.value = emptyPanel();
  search.value = "";
  const initial = initialListDates(props.view);
  from.value = initial.from;
  to.value = initial.to;
  applyFilters();
}

watch([from, to], applyFilters);

const rowKey = (row: AduanaQuoteListRow) => String(row.id);
const rowProps = ({ item }: { item: AduanaQuoteListRow }) => ({ class: rowClassOf(item) });
const createdDate = (date: string) => moment(date).locale("en").format("DD/MMM/YY");

function toggleThread(row: AduanaQuoteListRow) {
  expanded.value = expanded.value.includes(rowKey(row)) ? [] : [rowKey(row)];
}

function onThreadMessageSent(row: AduanaQuoteListRow, message: SentAduanaQuoteMessage & { body: string }) {
  Object.assign(row, withLastMessage(row, message));
}

function afterAction() {
  returningQuoteId.value = null;
  cancellingQuoteId.value = null;
  load();
}

onMounted(() => Promise.all([store.loadCatalogs(), appStore.cargarClientes()]));
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <v-row class="mb-2 align-center">
      <v-col
        v-for="chip in summary"
        :key="chip.id"
        cols="12"
        lg="2"
        class="d-none d-md-flex"
      >
        <v-chip
          size="small"
          variant="flat"
          :color="chip.color"
          style="cursor: pointer"
          @click="filterByStatus(chip.id)"
        >
          {{ chip.nombre_estado }} Total: {{ chip.cantidad }}
        </v-chip>
      </v-col>
      <v-spacer />
      <v-btn
        v-if="canCreate"
        color="teal-darken-2"
        variant="elevated"
        class="ma-2"
        :to="{ name: 'aduanaQuoteNew' }"
      >
        NUEVA COTIZACIÓN
      </v-btn>
    </v-row>
    <div class="applied-filters">
      <div class="d-flex flex-wrap align-center ga-4">
        <h2 class="applied-filters__title">
          Filtros Aplicados
        </h2>
        <v-btn
          color="default"
          variant="outlined"
          size="small"
          prepend-icon="mdi-filter-remove"
          @click="clearFilters"
        >
          Limpiar Filtro
        </v-btn>
      </div>
      <v-divider class="my-3" />
      <v-row density="compact">
        <v-col
          cols="12"
          sm="4"
        >
          <v-text-field
            :model-value="dateLabels.by"
            label="Fecha Por"
            prepend-icon="mdi-calendar-month"
            variant="outlined"
            density="compact"
            readonly
          />
        </v-col>
        <v-col
          cols="12"
          sm="4"
        >
          <FormatFecha
            v-model="from"
            :label="dateLabels.from"
            outlined
            dense
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="4"
        >
          <FormatFecha
            v-model="to"
            :label="dateLabels.to"
            outlined
            dense
            clearable
          />
        </v-col>
      </v-row>
    </div>
    <v-row
      density="compact"
      class="mt-2"
    >
      <v-col
        cols="12"
        lg="4"
      >
        <v-text-field
          v-model="search"
          label="Buscar"
          placeholder="Buscar..."
          append-inner-icon="mdi-magnify"
          variant="outlined"
          density="compact"
          clearable
          @keydown.enter="applyFilters"
          @click:append-inner="applyFilters"
        />
      </v-col>
      <v-col
        cols="12"
        lg="8"
        class="text-right"
      >
        <v-btn
          color="info"
          size="small"
          class="mx-1 my-1"
          prepend-icon="mdi-filter"
          @click="panelOpen = true"
        >
          Filtrar
        </v-btn>
        <v-btn
          color="default"
          size="small"
          class="mx-1 my-1"
          prepend-icon="mdi-filter-remove"
          @click="clearFilters"
        >
          Limpiar
        </v-btn>
      </v-col>
    </v-row>
    <v-data-table-server
      v-model:expanded="expanded"
      :headers="headers"
      :items="rows"
      :items-length="total"
      :items-per-page="itemsPerPage"
      :page="page"
      :item-value="rowKey"
      :loading="loading"
      :mobile="smAndDown"
      :row-props="rowProps"
      loading-text="Cargando cotizaciones de aduana…"
      :no-data-text="NO_DATA_TEXTS[view]"
      class="elevation-1 aduana-quote-list"
      @update:options="onOptions"
    >
      <template #[`item.actions`]="{ item }">
        <v-btn-toggle>
          <v-tooltip
            location="top"
            text="Ver"
          >
            <template #activator="{ props: tooltip }">
              <v-btn
                v-bind="tooltip"
                variant="text"
                icon
                size="x-small"
                :aria-label="`Ver la cotización ${item.number}`"
                :to="{ name: 'aduanaQuoteView', params: { quoteId: item.id } }"
              >
                <v-icon
                  color="#4A148C"
                  size="small"
                >
                  mdi-eye
                </v-icon>
              </v-btn>
            </template>
          </v-tooltip>
          <v-tooltip
            v-if="canEdit"
            location="top"
            text="Editar"
          >
            <template #activator="{ props: tooltip }">
              <v-btn
                v-bind="tooltip"
                variant="text"
                icon
                size="x-small"
                :aria-label="`Editar la cotización ${item.number}`"
                :to="{ name: 'aduanaQuoteEdit', params: { quoteId: item.id } }"
              >
                <v-icon
                  color="#FB9514"
                  size="small"
                >
                  mdi-pencil
                </v-icon>
              </v-btn>
            </template>
          </v-tooltip>
          <v-tooltip
            location="top"
            text="Comunicación interna"
          >
            <template #activator="{ props: tooltip }">
              <v-btn
                v-bind="tooltip"
                variant="text"
                icon
                size="x-small"
                aria-label="Comunicación interna"
                :aria-expanded="expanded.includes(rowKey(item))"
                @click="toggleThread(item)"
              >
                <v-icon
                  color="#1A237E"
                  size="small"
                >
                  mdi-message-text-outline
                </v-icon>
              </v-btn>
            </template>
          </v-tooltip>
          <AduanaPricingRequestButton
            v-if="canEdit"
            :quote-id="item.id"
            :blocked="item.pricing_request_blocked"
            :requested-at="item.last_pricing_request_at"
            @requested="load"
          />
          <template v-if="canEdit && view === 'pending_send'">
            <v-tooltip
              location="top"
              text="No se puede procesar"
            >
              <template #activator="{ props: tooltip }">
                <v-btn
                  v-bind="tooltip"
                  variant="text"
                  icon
                  size="x-small"
                  aria-label="No se puede procesar"
                  @click="returningQuoteId = item.id"
                >
                  <v-icon
                    color="#1A237E"
                    size="small"
                  >
                    mdi-file-undo-outline
                  </v-icon>
                </v-btn>
              </template>
            </v-tooltip>
            <v-tooltip
              location="top"
              text="Anular solicitud"
            >
              <template #activator="{ props: tooltip }">
                <v-btn
                  v-bind="tooltip"
                  variant="text"
                  icon
                  size="x-small"
                  aria-label="Anular solicitud"
                  @click="cancellingQuoteId = item.id"
                >
                  <v-icon
                    color="#1A237E"
                    size="small"
                  >
                    mdi-cancel
                  </v-icon>
                </v-btn>
              </template>
            </v-tooltip>
          </template>
        </v-btn-toggle>
      </template>
      <template #[`item.created_on`]="{ item }">
        {{ createdDate(item.created_on) }}<br>{{ item.created_time }}
      </template>
      <template #[`item.number`]="{ item }">
        {{ item.number }}-A
        <v-chip
          v-if="!item.is_complete"
          size="x-small"
          variant="tonal"
          class="ms-1"
        >
          Borrador
        </v-chip>
        <span
          v-if="consolidationPairs.pairOf(item.id)"
          class="d-block"
          @click.stop
        >
          <QuoteConsolidationChip
            side="aduana"
            :pair="consolidationPairs.pairOf(item.id)!"
            compact
          />
        </span>
      </template>
      <template #[`item.modality_code`]="{ item }">
        {{ modalityShort(item.modality_code) }}
      </template>
      <template #[`item.priority`]="{ item }">
        <QuotePriorityChip
          :name="item.priority"
          :color="item.priority_color"
        />
      </template>
      <template #[`item.last_message_body`]="{ item }">
        <LastCommentPill
          :direction="item.last_message_direction"
          :body="item.last_message_body"
          :priority-color="item.priority_color"
        />
        <span
          v-if="item.message_count > 1"
          class="text-body-small text-medium-emphasis ms-1"
        >({{ item.message_count }} mensajes)</span>
      </template>
      <template #expanded-row="{ columns, item }">
        <tr>
          <td
            :colspan="columns.length"
            class="thread-row__cell"
          >
            <div class="thread-row__content">
              <AduanaQuoteThread
                :quote-id="item.id"
                collapsible
                @sent="(message) => onThreadMessageSent(item, message)"
                @collapse="expanded = []"
              />
            </div>
          </td>
        </tr>
      </template>
    </v-data-table-server>
    <AduanaReturnQuoteDialog
      :quote-id="returningQuoteId"
      @returned="afterAction"
      @close="returningQuoteId = null"
    />
    <AduanaCancelRequestDialog
      :quote-id="cancellingQuoteId"
      @cancelled="afterAction"
      @close="cancellingQuoteId = null"
    />
    <AduanaQuoteFilterPanel
      v-model="panelOpen"
      :filters="panel"
      :from="from"
      :to="to"
      :dated="!view"
      @apply="applyPanel"
      @clear="clearFilters"
    />
  </v-card>
</template>

<style scoped>
.applied-filters {
  padding: 16px 24px;
  border-radius: 16px;
  background: #f4f6fc;
}

.applied-filters__title {
  margin: 0;
  font-size: 24px;
  font-weight: 400;
}

/* Pricing's row colors by status. */
.aduana-quote-list :deep(tr.t-red) {
  color: red;
}

.aduana-quote-list :deep(tr.t-green) {
  color: green;
}

.aduana-quote-list :deep(tr.t-green-approved) {
  background-color: #c8e6c9 !important;
  color: #2e7d32 !important;
  font-weight: 500;
}

.aduana-quote-list :deep(tr.t-black) {
  color: #000;
}

.aduana-quote-list :deep(.v-table__wrapper) {
  container-type: inline-size;
}

.thread-row__cell {
  padding: 0 !important;
}

/* Keeps the thread inside the visible part of a table that scrolls sideways. */
.thread-row__content {
  position: sticky;
  left: 0;
  box-sizing: border-box;
  width: 100cqi;
  padding: 8px 16px 16px;
}

@media (max-width: 959.98px) {
  .thread-row__content {
    position: static;
    width: auto;
    padding: 0;
  }
}
</style>
