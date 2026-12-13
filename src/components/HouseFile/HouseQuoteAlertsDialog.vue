<script setup lang="ts">
import { computed, ref, watch } from "vue";
import QuoteAlertConfirmDialog from "./QuoteAlertConfirmDialog.vue";
import QuoteAlertDetail from "./QuoteAlertDetail.vue";
import {
  ALERT_INFO,
  fetchHouseAlerts,
  hasPending,
  verifyHouseAlert,
  type AlertCode,
  type HouseQuoteAlert,
} from "./houseQuoteAlerts";

// Alertas importantes del house asociado a una cotización. Se abre al entrar mientras falte verificar alguna;
// cada verificación pide confirmación y guarda quién y cuándo en el backend.

const props = defineProps<{ houseId: number; canVerify: boolean }>();

const open = ref(false);
const alerts = ref<HouseQuoteAlert[]>([]);
const saving = ref<AlertCode | null>(null);
const error = ref("");
// Alerta que el usuario quiere verificar: se pide confirmación antes de guardarla.
const confirming = ref<AlertCode | null>(null);
const rows = computed(() => alerts.value.map((alert) => ({ ...alert, ...ALERT_INFO[alert.codigo] })));

async function load(houseId: number) {
  open.value = false;
  alerts.value = [];
  if (!houseId) return;
  alerts.value = await fetchHouseAlerts(houseId);
  open.value = hasPending(alerts.value);
}

async function confirmVerify() {
  const codigo = confirming.value;
  confirming.value = null;
  if (!codigo) return;
  saving.value = codigo;
  error.value = "";
  const result = await verifyHouseAlert(props.houseId, codigo);
  saving.value = null;
  if ("error" in result) {
    error.value = result.error;
    return;
  }
  alerts.value = result.alertas;
  if (!hasPending(alerts.value)) setTimeout(() => (open.value = false), 700);
}

watch(() => props.houseId, load, { immediate: true });
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="560"
    scrollable
  >
    <v-card class="quote-alerts">
      <div class="quote-alerts__header">
        <v-icon
          icon="mdi-alert"
          size="38"
          class="quote-alerts__header-icon"
        />
        <h2 class="quote-alerts__title">
          ALERTAS IMPORTANTES
        </h2>
        <v-btn
          icon="mdi-close"
          variant="text"
          color="white"
          size="small"
          aria-label="Cerrar"
          @click="open = false"
        />
      </div>

      <v-card-text class="quote-alerts__body">
        <div
          v-for="alert in rows"
          :key="alert.codigo"
          class="quote-alerts__item"
          :class="`quote-alerts__item--${alert.tone}`"
        >
          <v-icon
            :icon="alert.icon"
            size="40"
            class="quote-alerts__item-icon"
          />
          <div class="quote-alerts__item-text">
            <div class="quote-alerts__item-title">
              {{ alert.title }}
            </div>
            <div class="quote-alerts__item-desc">
              {{ alert.text }}
            </div>
            <QuoteAlertDetail :items="alert.detalle" />
          </div>
          <v-btn
            v-if="alert.verificado"
            class="quote-alerts__done"
            variant="outlined"
            color="green-darken-3"
            prepend-icon="mdi-check-circle"
            rounded="pill"
            :ripple="false"
            tabindex="-1"
          >
            Verificado
          </v-btn>
          <v-btn
            v-else
            color="green-darken-3"
            variant="flat"
            prepend-icon="mdi-check"
            rounded="pill"
            :loading="saving === alert.codigo"
            :disabled="!canVerify || (saving !== null && saving !== alert.codigo)"
            @click="confirming = alert.codigo"
          >
            Verificar
          </v-btn>
        </div>

        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          :text="error"
        />

        <div class="quote-alerts__note">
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
    :title="confirming && ALERT_INFO[confirming].title"
    @confirm="confirmVerify"
    @cancel="confirming = null"
  />
</template>

<style scoped>
.quote-alerts {
  border: 2px solid #f28b8b;
  border-radius: 14px !important;
  box-shadow: 0 0 28px rgba(229, 57, 53, 0.35) !important;
  overflow: hidden;
}

.quote-alerts__header {
  align-items: center;
  background: linear-gradient(180deg, #e53935 0%, #c62828 100%);
  color: #fff;
  display: flex;
  gap: 12px;
  padding: 14px 12px 14px 20px;
}

.quote-alerts__header-icon {
  color: #fff;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.25));
}

.quote-alerts__title {
  flex: 1;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  margin: 0;
}

.quote-alerts__body {
  background: #fff5f5;
  display: grid;
  gap: 10px;
  padding: 14px !important;
}

.quote-alerts__item {
  align-items: center;
  border-radius: 10px;
  display: flex;
  gap: 14px;
  padding: 14px 16px;
}

.quote-alerts__item--permisos {
  background: #fde8e8;
}

.quote-alerts__item--certificado {
  background: #fdeee2;
}

.quote-alerts__item--peligrosa {
  background: #fde5e5;
}

.quote-alerts__item--permisos .quote-alerts__item-icon {
  color: #e05a5a;
}

.quote-alerts__item--certificado .quote-alerts__item-icon {
  color: #f0a020;
}

.quote-alerts__item--peligrosa .quote-alerts__item-icon {
  color: #e8590c;
}

.quote-alerts__item-text {
  border-left: 2px solid rgba(198, 40, 40, 0.35);
  flex: 1;
  min-width: 0;
  padding-left: 14px;
}

.quote-alerts__item-title {
  color: #2b1a1a;
  font-size: 1.1rem;
  font-weight: 700;
}

.quote-alerts__item-desc {
  color: #5d4b4b;
  font-size: 0.9rem;
  line-height: 1.35;
}

.quote-alerts__done {
  background: #eaf7ea;
  pointer-events: none;
}

.quote-alerts__note {
  align-items: center;
  background: #fbe3e3;
  border-radius: 8px;
  color: #4a3a3a;
  display: flex;
  font-size: 0.875rem;
  gap: 8px;
  justify-content: center;
  padding: 8px 12px;
  text-align: center;
}

@media (max-width: 480px) {
  .quote-alerts__item {
    flex-wrap: wrap;
  }

  .quote-alerts__item .v-btn {
    margin-left: auto;
  }
}
</style>
