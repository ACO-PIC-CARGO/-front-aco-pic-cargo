<script setup lang="ts">
import { computed, ref, watch } from "vue";
import HistoryPager from "./HistoryPager.vue";
import {
  DEFAULT_PAGE_SIZE,
  HISTORY_LABELS,
  LINK_TARGETS,
  displayDate,
  docLines,
  documentTotals,
  money,
  pageOf,
} from "./accountHistory";
import type { HistoryKind, HistoryLink, HistoryPeriod, HistorySection } from "./accountHistory";

// Una parte del estado de cuenta (embarques llegados o no llegados): su libro y su resumen por factura,
// cada tabla con su propia paginación (10 filas por defecto).
const props = defineProps<{
  kind: HistoryKind;
  section: HistorySection;
  period: HistoryPeriod;
  canFollow: (link: HistoryLink | null) => boolean;
}>();
const emit = defineEmits<{ follow: [link: HistoryLink] }>();
const follow = (link: HistoryLink) => emit("follow", link);

const labels = computed(() => HISTORY_LABELS[props.kind]);
const reportPeriod = computed(() => props.period);

const movesPage = ref(1);
const movesSize = ref(DEFAULT_PAGE_SIZE);
const docsPage = ref(1);
const docsSize = ref(DEFAULT_PAGE_SIZE);
watch(
  () => props.section,
  () => {
    movesPage.value = 1;
    docsPage.value = 1;
  },
);
const pagedMovements = computed(() => pageOf(props.section.movements, movesPage.value, movesSize.value));
const pagedDocuments = computed(() => pageOf(props.section.documents, docsPage.value, docsSize.value));

const totals = computed(() => documentTotals(props.section.documents));
const showOpening = computed(() => !!props.period.from && Number(props.section.opening) !== 0);
const amountOrDash = (value: number) => (Number(value) ? money(value) : "—");
</script>

<template>
  <section class="history-section mb-6">
    <div class="part-title">
      <span>{{ section.title }}</span>
      <span class="part-totals">
        {{ labels.charged }}: USD {{ money(section.charged) }} · {{ labels.paid }}: USD {{ money(section.paid) }} ·
        {{ labels.balance }}: USD {{ money(section.balance) }}
      </span>
    </div>
    <div class="table-wrap mb-5">
      <table class="statement-table">
        <thead>
          <tr>
            <th class="center date-col">
              Fecha
            </th>
            <th>Documento / Concepto</th>
            <th class="num amount-col">
              Cargo (USD)
            </th>
            <th class="num amount-col">
              {{ labels.payment }} (USD)
            </th>
            <th class="num amount-col">
              Saldo (USD)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-if="showOpening && movesPage === 1"
            class="opening"
          >
            <td />
            <td>Saldo anterior al {{ displayDate(reportPeriod.from) }}</td>
            <td class="num">
              —
            </td>
            <td class="num">
              —
            </td>
            <td class="num">
              {{ money(section.opening) }}
            </td>
          </tr>
          <template
            v-for="(movement, index) in pagedMovements"
            :key="index"
          >
            <tr :class="{ payment: movement.kind === 'PAYMENT' }">
              <td class="center">
                {{ displayDate(movement.date) || "Sin fecha" }}
              </td>
              <td v-if="movement.kind === 'PAYMENT'">
                <div class="with-eye">
                  <div>
                    <b>{{ movement.concept }}</b>
                    <span
                      v-if="movement.detail"
                      class="muted"
                    > ({{ movement.detail }})</span>
                  </div>
                  <v-btn
                    v-if="canFollow(movement.link)"
                    icon="mdi-eye-outline"
                    variant="text"
                    size="small"
                    density="comfortable"
                    color="primary"
                    :aria-label="LINK_TARGETS[movement.link!.screen].tooltip"
                    v-tooltip="LINK_TARGETS[movement.link!.screen].tooltip"
                    @click="follow(movement.link!)"
                  />
                </div>
              </td>
              <td v-else>
                <div class="with-eye">
                  <div>
                    <div
                      v-for="(line, position) in docLines(movement.concept)"
                      :key="position"
                      :class="{ 'doc-line': position }"
                    >
                      {{ line }}
                    </div>
                    <div
                      v-if="movement.detail"
                      class="muted"
                    >
                      {{ movement.detail }}
                    </div>
                  </div>
                  <v-btn
                    v-if="canFollow(movement.link)"
                    icon="mdi-eye-outline"
                    variant="text"
                    size="small"
                    density="comfortable"
                    color="primary"
                    :aria-label="LINK_TARGETS[movement.link!.screen].tooltip"
                    v-tooltip="LINK_TARGETS[movement.link!.screen].tooltip"
                    @click="follow(movement.link!)"
                  />
                </div>
              </td>
              <td class="num">
                {{ amountOrDash(movement.charge) }}
              </td>
              <td
                class="num"
                :class="{ strong: movement.kind === 'PAYMENT' }"
              >
                {{ amountOrDash(movement.payment) }}
              </td>
              <td
                class="num"
                :class="{ strong: movement.kind === 'PAYMENT' }"
              >
                {{ money(movement.balance) }}
              </td>
            </tr>
            <tr
              v-if="movement.kind === 'PAYMENT' && movement.applications.length"
              class="applications"
            >
              <td />
              <td colspan="4">
                <div>↳ <b>Aplicación:</b></div>
                <div
                  v-for="(application, position) in movement.applications"
                  :key="position"
                  class="application-line"
                >
                  {{ application.code }}: <b>{{ money(application.amount) }}</b>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot>
          <tr class="total">
            <td />
            <td>Totales</td>
            <td class="num">
              {{ money(section.charged) }}
            </td>
            <td class="num">
              {{ money(section.paid) }}
            </td>
            <td class="num pending">
              {{ money(section.balance) }}
            </td>
          </tr>
        </tfoot>
      </table>
      <HistoryPager
        v-model:page="movesPage"
        v-model:size="movesSize"
        :total="section.movements.length"
      />
    </div>

    <div class="section-title">
      Resumen por Factura · {{ section.title }}
    </div>
    <div class="table-wrap">
      <table class="statement-table summary-table">
        <thead>
          <tr>
            <th>Factura</th>
            <th class="center">
              Fecha
            </th>
            <th class="num">
              Importe (USD)
            </th>
            <th class="num">
              Aplicado (USD)
            </th>
            <th class="num">
              Pendiente (USD)
            </th>
            <th class="center">
              Estado
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(doc, index) in pagedDocuments"
            :key="index"
          >
            <td>
              <div class="with-eye">
                <div>
                  <div
                    v-for="(line, position) in docLines(doc.code)"
                    :key="position"
                    :class="position ? 'doc-line' : 'font-weight-bold'"
                  >
                    {{ line }}
                  </div>
                </div>
                <v-btn
                  v-if="canFollow(doc.link)"
                  icon="mdi-eye-outline"
                  variant="text"
                  size="small"
                  density="comfortable"
                  color="primary"
                  :aria-label="LINK_TARGETS[doc.link!.screen].tooltip"
                  v-tooltip="LINK_TARGETS[doc.link!.screen].tooltip"
                  @click="follow(doc.link!)"
                />
              </div>
            </td>
            <td class="center">
              {{ displayDate(doc.date) || "Sin fecha" }}
            </td>
            <td class="num">
              {{ money(doc.amount) }}
            </td>
            <td class="num">
              {{ money(doc.applied) }}
            </td>
            <td class="num">
              {{ money(doc.pending) }}
            </td>
            <td class="center">
              {{ doc.status }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="total">
            <td colspan="2">
              Total
            </td>
            <td class="num">
              {{ money(totals.amount) }}
            </td>
            <td class="num">
              {{ money(totals.applied) }}
            </td>
            <td class="num pending">
              {{ money(totals.pending) }}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
      <HistoryPager
        v-model:page="docsPage"
        v-model:size="docsSize"
        :total="section.documents.length"
      />
    </div>
  </section>
</template>

<style scoped>
.pending {
  color: #b91c1c !important;
}
.part-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding-bottom: 4px;
  border-bottom: 2px solid #1e3a8a;
  color: #1e3a8a;
  font-size: 1.15rem;
  font-weight: 800;
  text-transform: uppercase;
}
.part-totals {
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: none;
  color: #334155;
}
.table-wrap {
  overflow-x: auto;
}
.statement-table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  border: 1px solid #cbd5e1;
}
.statement-table th {
  background: #334155;
  color: #fff;
  padding: 8px 10px;
  text-align: left;
  font-weight: 700;
}
.statement-table td {
  padding: 6px 10px;
  border-bottom: 1px solid #e2e8f0;
  vertical-align: top;
}
.statement-table td + td,
.statement-table th + th {
  border-left: 1px solid #e2e8f0;
}
.statement-table .num {
  text-align: right;
  white-space: nowrap;
}
.statement-table .center {
  text-align: center;
  white-space: nowrap;
}
.date-col {
  width: 110px;
}
.amount-col {
  width: 140px;
}
.muted {
  color: #64748b;
  font-size: 0.8rem;
}
.payment td,
.applications td {
  background: #f8fafc;
}
.applications td {
  font-size: 0.82rem;
}
.doc-line {
  padding-left: 12px;
  color: #475569;
  font-size: 0.85rem;
}
.application-line {
  padding-left: 18px;
}
.strong {
  font-weight: 700;
}
.with-eye {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.opening td {
  font-style: italic;
  background: #f1f5f9;
}
.total td {
  background: #e8eef7;
  font-weight: 800;
  color: #1e3a8a;
  font-size: 1.02rem;
}
.section-title {
  background: #334155;
  color: #fff;
  padding: 8px 12px;
  font-weight: 700;
  border-radius: 6px 6px 0 0;
}
.summary-table {
  border-top: none;
}
.summary-table th {
  background: #e2e8f0;
  color: #1e293b;
}
</style>
