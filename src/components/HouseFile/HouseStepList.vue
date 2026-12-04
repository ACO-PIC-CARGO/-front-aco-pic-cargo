<script setup lang="ts">
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import HouseStepItem from "./HouseStepItem.vue";
import HouseStepConfirmDialog from "./HouseStepConfirmDialog.vue";
import HouseStepWeightCheckDialog from "./HouseStepWeightCheckDialog.vue";
import TrackingLinkButton from "./TrackingLinkButton.vue";
import QuoteUpdateRequestButton from "./QuoteUpdateRequestButton.vue";
import { useHousesStore } from "@/stores/houses";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { useHouseTrackingStore } from "@/stores/houseTracking";
import { needsWeightCheck, quotedValue } from "./weightCheck";
import { quoteValidityBadge } from "./stepValidation";
import { blockingStepName, todayIn } from "./houseTrackingFormat";
import type { HouseTrackingStep, StepDialogMode, WeightCheck } from "@/types/houseTracking";

const props = defineProps<{ houseId: number; loadError: string }>();
const emit = defineEmits<{ retry: [] }>();

const housesStore = useHousesStore();
const store = useHouseTrackingStore();
const { phases, loading } = storeToRefs(store);
const dialog = ref(false);
const selectedId = ref<number | null>(null);
const dialogMode = ref<StepDialogMode>("confirm");
const weightDialog = ref(false);
const weightCheck = ref<WeightCheck | null>(null);
const { timeZone } = storeToRefs(useBranchTimeZoneStore());
const allSteps = computed(() => phases.value.flatMap((phase) => phase.steps));
const quoteBadge = computed(() => quoteValidityBadge(allSteps.value, todayIn(timeZone.value)));
const selected = computed(() => allSteps.value.find((step) => step.id === selectedId.value) ?? null);
const nextStepName = computed(() => blockingStepName(allSteps.value));
const lastConfirmed = computed(() => allSteps.value.filter((step) => step.state === "confirmed").pop() ?? null);

function openDialog(step: HouseTrackingStep, mode: StepDialogMode) {
  selectedId.value = step.id;
  dialogMode.value = mode;
  weightCheck.value = null;
  if (needsWeightCheck(step, mode)) weightDialog.value = true;
  else dialog.value = true;
}

function continueAfterWeightCheck(check: WeightCheck) {
  weightCheck.value = check;
  dialog.value = true;
}

async function unconfirmStep(step: HouseTrackingStep) {
  if (lastConfirmed.value && lastConfirmed.value.id !== step.id) {
    Swal.fire({ icon: "warning", text: `Primero desconfirma «${lastConfirmed.value.name}».` });
    return;
  }
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    titleText: `¿Desconfirmar «${step.name}»?`,
    text: step.sent_at
      ? "El paso vuelve a quedar pendiente y sale del tracking del cliente, con sus comentarios."
      : "El paso vuelve a quedar pendiente.",
    showCancelButton: true,
    confirmButtonText: "Desconfirmar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const reason = await store.unconfirm(props.houseId, step.id);
  if (reason) Swal.fire({ icon: "warning", text: reason });
}
</script>

<template>
  <v-card
    tag="section"
    variant="flat"
    border
    rounded="lg"
    class="pa-3"
    aria-labelledby="house-step-list-title"
  >
    <div class="d-flex flex-wrap align-center justify-space-between ga-2">
      <h2
        id="house-step-list-title"
        class="text-title-medium font-weight-bold ma-0"
      >
        Servicios a Realizar
      </h2>
      <v-alert
        v-if="quoteBadge?.warning"
        color="warning-strong"
        variant="flat"
        density="compact"
        icon="mdi-alert"
        class="flex-grow-1 text-body-large font-weight-bold"
        :text="quoteBadge.label"
      />
    </div>
    <div class="d-flex flex-wrap align-center justify-end ga-2 mt-2">
      <QuoteUpdateRequestButton :house-id="props.houseId" />
      <TrackingLinkButton :house-id="props.houseId" />
    </div>
    <div class="d-flex flex-wrap align-center ga-2 my-2">
      <v-chip
        prepend-icon="mdi-web"
        variant="outlined"
        label
      >
        Incoterm <strong class="ms-1">{{ housesStore.house.incoterms || "—" }}</strong>
      </v-chip>
      <v-chip
        v-if="quoteBadge && !quoteBadge.warning"
        prepend-icon="mdi-file-check-outline"
        variant="tonal"
        size="small"
        label
      >
        {{ quoteBadge.label }}
      </v-chip>
      <v-alert
        density="compact"
        variant="tonal"
        color="primary"
        icon="mdi-information-outline"
        class="flex-grow-1 text-body-small"
        :class="{ 'house-step-list__notice--own-line': quoteBadge && !quoteBadge.warning }"
        text="Confirma cada paso en orden. Para que tu cliente lo vea, envía uno de sus comentarios con «Enviar a tracking». Tu cliente también ve el próximo paso con su fecha."
      />
    </div>
    <v-alert
      v-if="loadError"
      type="error"
      variant="tonal"
      :text="loadError"
    >
      <template #append>
        <v-btn
          variant="text"
          @click="emit('retry')"
        >
          Reintentar
        </v-btn>
      </template>
    </v-alert>
    <v-skeleton-loader
      v-else-if="loading && !allSteps.length"
      type="table-row@6"
    />
    <p
      v-else-if="!allSteps.length"
      class="text-body-medium text-medium-emphasis"
    >
      Tu empresa aún no tiene pasos de seguimiento. Configúralos en Ficheros › Fases y pasos.
    </p>
    <v-table
      v-else
      density="compact"
    >
      <thead>
        <tr>
          <th class="px-1">
            #
          </th>
          <th class="px-1">
            Servicio
          </th>
          <th class="px-1">
            Fecha
          </th>
          <th class="px-1">
            Estado
          </th>
          <th class="px-1 text-center">
            Confirmar
          </th>
          <th class="px-0">
            <span class="d-sr-only">Comentarios</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <HouseStepItem
          v-for="step in allSteps"
          :key="step.id"
          :house-id="props.houseId"
          :step="step"
          :blocked-by="step.state === 'blocked' ? nextStepName : null"
          @confirm="openDialog(step, 'confirm')"
          @unconfirm="unconfirmStep(step)"
          @edit-date="openDialog(step, 'date')"
        />
      </tbody>
    </v-table>
    <HouseStepConfirmDialog
      v-model="dialog"
      :house-id="props.houseId"
      :step="selected"
      :mode="dialogMode"
      :validation="weightCheck"
    />
    <HouseStepWeightCheckDialog
      v-model="weightDialog"
      :quoted-weight="quotedValue(housesStore.house.peso)"
      :quoted-volume="quotedValue(housesStore.house.volumen)"
      @confirmed="continueAfterWeightCheck"
    />
  </v-card>
</template>

<style scoped>
.house-step-list__notice--own-line {
  flex-basis: 100%;
}
</style>
