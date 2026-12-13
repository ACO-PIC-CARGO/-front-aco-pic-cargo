<script setup lang="ts">
import { computed, ref, watch } from "vue";
import HouseQuoteAlertsDialog from "./HouseQuoteAlertsDialog.vue";
import QuoteAlertConfirmDialog from "./QuoteAlertConfirmDialog.vue";
import QuoteAlertDetail from "./QuoteAlertDetail.vue";
import {
  ALERT_CODES,
  ALERT_INFO,
  fetchMasterAlerts,
  hasPending,
  verifyHouseAlert,
  type AlertCode,
  type MasterHouseAlerts,
} from "./houseQuoteAlerts";

// Alertas del master: lista los houses asociados a una cotización que tengan alertas que apliquen.
// Con un solo house se usa el diseño del house; con más de uno, la grilla "Alertas Operativas".

const props = defineProps<{ masterId: number; canVerify: boolean }>();

const houses = ref<MasterHouseAlerts[]>([]);
const open = ref(false);
const saving = ref<string | null>(null);
const error = ref("");
const confirming = ref<{ house: MasterHouseAlerts; codigo: AlertCode } | null>(null);

const singleHouseId = computed(() => (houses.value.length === 1 ? houses.value[0]!.id_house : 0));
const ACCENTS = ["#f6c343", "#5b9bf0", "#a77be8", "#5cc98a", "#f08a5b"];

function alertOf(house: MasterHouseAlerts, codigo: AlertCode) {
  return house.alertas.find((alert) => alert.codigo === codigo) ?? null;
}

function isVerified(house: MasterHouseAlerts, codigo: AlertCode) {
  return alertOf(house, codigo)?.verificado ?? false;
}

async function load(masterId: number) {
  open.value = false;
  houses.value = [];
  if (!masterId) return;
  houses.value = await fetchMasterAlerts(masterId);
  open.value = houses.value.length > 1 && houses.value.some((house) => hasPending(house.alertas));
}

async function confirmVerify() {
  const target = confirming.value;
  confirming.value = null;
  if (!target) return;
  const key = `${target.house.id_house}-${target.codigo}`;
  saving.value = key;
  error.value = "";
  const result = await verifyHouseAlert(target.house.id_house, target.codigo);
  saving.value = null;
  if ("error" in result) {
    error.value = result.error;
    return;
  }
  target.house.alertas = result.alertas;
  if (!houses.value.some((house) => hasPending(house.alertas))) setTimeout(() => (open.value = false), 700);
}

watch(() => props.masterId, load, { immediate: true });
</script>

<template>
  <HouseQuoteAlertsDialog
    v-if="singleHouseId"
    :house-id="singleHouseId"
    :can-verify="canVerify"
  />

  <v-dialog
    v-else
    v-model="open"
    max-width="1080"
    scrollable
  >
    <v-card class="ops-alerts">
      <div class="ops-alerts__header">
        <div class="ops-alerts__bell">
          <v-icon
            icon="mdi-bell-outline"
            size="26"
          />
        </div>
        <div class="flex-grow-1">
          <h2 class="ops-alerts__title">
            Alertas Operativas
          </h2>
          <div class="ops-alerts__subtitle">
            Revisa y completa los requisitos operativos de cada cliente.
          </div>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="open = false"
        />
      </div>

      <v-card-text class="ops-alerts__body">
        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-2"
          :text="error"
        />

        <div
          v-for="(house, index) in houses"
          :key="house.id_house"
          class="ops-alerts__row"
          :style="{ '--accent': ACCENTS[index % ACCENTS.length] }"
        >
          <div class="ops-alerts__client">
            <div class="ops-alerts__client-icon">
              <v-icon
                icon="mdi-package-variant-closed"
                size="24"
              />
            </div>
            <div class="min-w-0">
              <div class="ops-alerts__client-name">
                Cliente: {{ house.cliente || "Sin cliente" }}
              </div>
              <div class="ops-alerts__client-file">
                Expediente: {{ house.expediente || "—" }}
              </div>
            </div>
          </div>

          <div
            v-for="codigo in ALERT_CODES"
            :key="codigo"
            class="ops-alerts__cell"
            :class="[`ops-alerts__cell--${ALERT_INFO[codigo].tone}`, { 'ops-alerts__cell--na': !alertOf(house, codigo) }]"
          >
            <v-icon
              :icon="ALERT_INFO[codigo].icon"
              size="34"
              class="ops-alerts__cell-icon"
            />
            <div class="ops-alerts__cell-main">
              <div class="ops-alerts__cell-title">
                {{ ALERT_INFO[codigo].title }}
              </div>
              <v-menu
                v-if="alertOf(house, codigo)"
                location="bottom"
                max-width="360"
              >
                <template #activator="{ props: menuProps }">
                  <v-btn
                    v-bind="menuProps"
                    size="x-small"
                    variant="outlined"
                    color="blue-darken-3"
                    prepend-icon="mdi-eye-outline"
                    class="ops-alerts__more"
                  >
                    Ver más
                  </v-btn>
                </template>
                <v-card class="pa-3 text-body-medium">
                  {{ ALERT_INFO[codigo].text }}
                  <QuoteAlertDetail :items="alertOf(house, codigo)?.detalle" />
                </v-card>
              </v-menu>
              <div
                v-else
                class="ops-alerts__na"
              >
                No aplica
              </div>
            </div>
            <template v-if="alertOf(house, codigo)">
              <v-progress-circular
                v-if="saving === `${house.id_house}-${codigo}`"
                indeterminate
                size="22"
                width="2"
                color="green-darken-3"
              />
              <v-checkbox-btn
                v-else
                :model-value="isVerified(house, codigo)"
                :readonly="isVerified(house, codigo)"
                :disabled="!canVerify && !isVerified(house, codigo)"
                color="green-darken-2"
                :aria-label="`Verificar ${ALERT_INFO[codigo].title} de ${house.cliente}`"
                class="ops-alerts__check"
                @update:model-value="(value) => value && (confirming = { house, codigo })"
              />
            </template>
          </div>
        </div>

        <div class="ops-alerts__note">
          <v-icon
            icon="mdi-information-outline"
            size="18"
          />
          Al marcar como verificado, esta alerta dejará de mostrarse.
        </div>
      </v-card-text>
    </v-card>
  </v-dialog>

  <QuoteAlertConfirmDialog
    :title="confirming && ALERT_INFO[confirming.codigo].title"
    :detail="confirming && confirming.house.cliente"
    @confirm="confirmVerify"
    @cancel="confirming = null"
  />
</template>

<style scoped>
.ops-alerts {
  border-radius: 14px !important;
}

.ops-alerts__header {
  align-items: center;
  background: linear-gradient(180deg, #f4f8ff 0%, #eaf1fc 100%);
  border-bottom: 1px solid #dbe5f3;
  display: flex;
  gap: 14px;
  padding: 14px 16px;
}

.ops-alerts__bell {
  align-items: center;
  background: #dce9fb;
  border-radius: 10px;
  color: #2f6fd1;
  display: flex;
  height: 44px;
  justify-content: center;
  width: 44px;
}

.ops-alerts__title {
  color: #14284b;
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 1.2;
  margin: 0;
}

.ops-alerts__subtitle {
  color: #4b5b73;
  font-size: 0.9rem;
}

.ops-alerts__body {
  background: #f7f9fc;
  display: grid;
  gap: 8px;
  padding: 12px !important;
}

.ops-alerts__row {
  align-items: stretch;
  background: #fff;
  border: 1px solid #e3e8f0;
  border-left: 6px solid var(--accent);
  border-radius: 10px;
  display: grid;
  gap: 8px;
  grid-template-columns: minmax(220px, 1.2fr) repeat(3, minmax(190px, 1fr));
  padding: 8px;
}

.ops-alerts__client {
  align-items: center;
  display: flex;
  gap: 10px;
  min-width: 0;
}

.ops-alerts__client-icon {
  align-items: center;
  background: #f1f3f7;
  border-radius: 8px;
  color: #5b6475;
  display: flex;
  flex: 0 0 40px;
  height: 40px;
  justify-content: center;
}

.ops-alerts__client-name {
  color: #14284b;
  font-size: 1rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.ops-alerts__client-file {
  color: #4b5b73;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}

.ops-alerts__cell {
  align-items: center;
  border-radius: 8px;
  display: flex;
  gap: 8px;
  padding: 6px 8px;
}

.ops-alerts__cell--permisos {
  background: #fdf3dc;
}

.ops-alerts__cell--permisos .ops-alerts__cell-icon {
  color: #d4910f;
}

.ops-alerts__cell--certificado {
  background: #e6effc;
}

.ops-alerts__cell--certificado .ops-alerts__cell-icon {
  color: #2f6fd1;
}

.ops-alerts__cell--peligrosa {
  background: #fde4e4;
}

.ops-alerts__cell--peligrosa .ops-alerts__cell-icon {
  color: #d32f2f;
}

.ops-alerts__cell--na {
  background: #f1f3f6;
}

.ops-alerts__cell--na .ops-alerts__cell-icon {
  color: #a7afbb;
}

.ops-alerts__cell-main {
  flex: 1;
  min-width: 0;
}

.ops-alerts__cell-title {
  color: #1d2433;
  font-size: 0.85rem;
  font-weight: 700;
  margin-bottom: 2px;
}

.ops-alerts__more {
  background: #fff;
  text-transform: none;
}

.ops-alerts__na {
  color: #7b8494;
  font-size: 0.8rem;
}

.ops-alerts__check {
  flex: 0 0 auto;
}

.ops-alerts__note {
  align-items: center;
  color: #4b5b73;
  display: flex;
  font-size: 0.85rem;
  gap: 8px;
  justify-content: center;
  padding: 4px;
}

@media (max-width: 900px) {
  .ops-alerts__row {
    grid-template-columns: 1fr;
  }
}
</style>
