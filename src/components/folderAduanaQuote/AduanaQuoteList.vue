<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import LastCommentPill from "@/components/folderPricing/LastCommentPill.vue";
import QuotePriorityChip from "@/components/folderPricing/QuotePriorityChip.vue";
import { withLastMessage } from "@/components/folderPricing/quoteListActions";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { AduanaQuoteListRow, AduanaQuoteView, Id } from "@/types/aduanaQuote";
import { hasFailed } from "@/utils/request";
import AduanaCancelRequestDialog from "./AduanaCancelRequestDialog.vue";
import AduanaPricingRequestButton from "./AduanaPricingRequestButton.vue";
import AduanaQuoteThread from "./AduanaQuoteThread.vue";
import AduanaReturnQuoteDialog from "./AduanaReturnQuoteDialog.vue";
import type { SentAduanaQuoteMessage } from "./aduanaQuoteFlowApi";
import { dayMonthYear, money } from "./aduanaQuoteFormat";
import { initialListDates } from "./aduanaQuoteListView";

const props = withDefaults(defineProps<{ view?: AduanaQuoteView }>(), { view: "" });

interface ListHeader {
  title: string;
  key: string;
  sortable: false;
  align?: "start" | "end";
  minWidth?: string;
}

const BASE_HEADERS: ListHeader[] = [
  { title: "Acciones", key: "actions", sortable: false },
  { title: "N°", key: "number", sortable: false },
  { title: "Fecha", key: "created_on", sortable: false },
  { title: "Cliente", key: "client", sortable: false },
  { title: "Sentido", key: "modality", sortable: false },
  { title: "Embarque", key: "shipment", sortable: false },
  { title: "Puerto aduanero", key: "customs_port", sortable: false },
  { title: "Estado", key: "status", sortable: false },
  { title: "Prioridad", key: "priority", sortable: false },
  { title: "Ejecutivo", key: "seller", sortable: false },
  { title: "Ejecutivo pricing", key: "pricing", sortable: false },
  { title: "Venta", key: "sale_total", sortable: false, align: "end" },
  { title: "Tipo", key: "is_complete", sortable: false },
];
const TAB_DATE_COLUMNS: Partial<Record<AduanaQuoteView, { after: string; column: ListHeader }>> = {
  pending_send: { after: "actions", column: { title: "Última solicitud", key: "last_pricing_request_at", sortable: false } },
  returned: { after: "created_on", column: { title: "Fecha de retorno a Ventas", key: "returned_to_sales_at", sortable: false } },
};
const LAST_COMMENT: ListHeader = { title: "Último comentario", key: "last_message_body", sortable: false, minWidth: "300px" };
const NO_DATA_TEXTS: Record<AduanaQuoteView, string> = {
  "": "Aún no hay cotizaciones de aduana en estas fechas. Crea una desde COTIZAR ADUANA.",
  pending_send: "No hay cotizaciones pendientes en esas fechas. Amplía las fechas en el filtro.",
  returned: "No hay solicitudes retornadas a Ventas por corregir.",
};
const DATE_LABELS: Record<AduanaQuoteView, { from: string; to: string }> = {
  "": { from: "Desde", to: "Hasta" },
  pending_send: { from: "Solicitud desde", to: "Solicitud hasta" },
  returned: { from: "Devuelta desde", to: "Devuelta hasta" },
};

/** The tabs hide the status, as Pricing does, and show their own date and the last comment. */
function headersFor(view: AduanaQuoteView): ListHeader[] {
  if (!view) return BASE_HEADERS;
  const headers = BASE_HEADERS.filter((header) => header.key !== "status");
  const dateColumn = TAB_DATE_COLUMNS[view];
  if (dateColumn) headers.splice(headers.findIndex((header) => header.key === dateColumn.after) + 1, 0, dateColumn.column);
  return [...headers, LAST_COMMENT];
}

const store = useAduanaQuoteStore();
const { statuses } = storeToRefs(store);
const { smAndDown } = useDisplay();
const { can } = usePermissions();
const canCreate = can("aduanaQuoteNew", "NUEVO");
const canEdit = can("aduanaQuoteList", "MODIFICAR");
const headers = headersFor(props.view);
const dateLabels = DATE_LABELS[props.view];
const dates = initialListDates(props.view);

const from = shallowRef<string | null>(dates.from);
const to = shallowRef<string | null>(dates.to);
const statusId = shallowRef<Id | null>(null);
const search = shallowRef("");
const page = shallowRef(1);
const itemsPerPage = shallowRef(25);
const rows = ref<AduanaQuoteListRow[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);
const expanded = ref<string[]>([]);
const returningQuoteId = shallowRef<Id | null>(null);
const cancellingQuoteId = shallowRef<Id | null>(null);

async function load() {
  loading.value = true;
  const answer = await store.list({
    view: props.view,
    from: from.value,
    to: to.value,
    status_id: statusId.value,
    search: search.value ?? "",
    page: page.value,
    itemsPerPage: itemsPerPage.value,
  });
  loading.value = false;
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
  rows.value = answer.estadoflag ? answer.data : [];
  total.value = Number(rows.value[0]?.total_count ?? 0);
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

const rowKey = (row: AduanaQuoteListRow) => String(row.id);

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

onMounted(() => store.loadStatuses());
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <v-row
      density="compact"
      class="mb-2"
    >
      <v-col
        cols="12"
        sm="6"
        md="2"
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
        sm="6"
        md="2"
      >
        <FormatFecha
          v-model="to"
          :label="dateLabels.to"
          outlined
          dense
          clearable
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-select
          v-model="statusId"
          :items="statuses"
          item-title="name"
          item-value="id"
          label="Estado"
          clearable
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-text-field
          v-model="search"
          label="Cliente o número"
          prepend-inner-icon="mdi-magnify"
          clearable
          variant="outlined"
          density="compact"
          @keydown.enter="applyFilters"
        />
      </v-col>
      <v-col
        cols="12"
        md="2"
        class="d-flex flex-wrap ga-2"
      >
        <v-btn
          color="primary"
          variant="tonal"
          prepend-icon="mdi-filter"
          @click="applyFilters"
        >
          Buscar
        </v-btn>
        <v-btn
          v-if="canCreate"
          color="success"
          prepend-icon="mdi-plus"
          :to="{ name: 'aduanaQuoteNew' }"
        >
          Cotizar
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
      loading-text="Cargando cotizaciones de aduana…"
      :no-data-text="NO_DATA_TEXTS[view]"
      class="elevation-1 aduana-quote-list"
      @update:options="onOptions"
    >
      <template #[`item.actions`]="{ item }">
        <div class="d-flex align-center">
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
        </div>
      </template>
      <template #[`item.created_on`]="{ item }">
        {{ dayMonthYear(item.created_on) }}
      </template>
      <template #[`item.priority`]="{ item }">
        <QuotePriorityChip
          :name="item.priority"
          :color="item.priority_color"
        />
      </template>
      <template #[`item.sale_total`]="{ item }">
        {{ money(Number(item.sale_total ?? 0)) }}
      </template>
      <template #[`item.is_complete`]="{ item }">
        <v-chip
          :color="item.is_complete ? 'success' : 'grey'"
          size="small"
          variant="tonal"
        >
          {{ item.is_complete ? "Completa" : "Borrador" }}
        </v-chip>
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
  </v-card>
</template>

<style scoped>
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
