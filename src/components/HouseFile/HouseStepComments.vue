<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { useHouseTrackingStore } from "@/stores/houseTracking";
import { useTrackingStepCommentsStore } from "@/stores/trackingStepComments";
import { useHousesStore } from "@/stores/houses";
import { useHouseEditStore } from "@/stores/houseEdit";
import SendToTrackingButton from "./SendToTrackingButton.vue";
import { commentSendState, customsComment, customsDataLine, fillCustomsData, isCustomsStep, isLastSentComment, stepDateTimeLabel } from "./houseTrackingFormat";
import type { CustomsData } from "./houseTrackingFormat";
import type { HouseTrackingComment, HouseTrackingStep } from "@/types/houseTracking";
import { usePermissions } from "@/composables/usePermissions";
import { useHouseScreen } from "@/composables/useHouseScreen";

const COMMENT_MAX = 1000;
const COMMENT_MESSAGE = `Escribe el comentario (hasta ${COMMENT_MAX} caracteres).`;

const props = defineProps<{ houseId: number; step: HouseTrackingStep }>();

const store = useHouseTrackingStore();
const stepComments = useTrackingStepCommentsStore();
const { timeZone } = storeToRefs(useBranchTimeZoneStore());
const { can } = usePermissions();
const houseScreen = useHouseScreen();
const adding = ref(false);
const loadingOptions = ref(false);
const comment = ref("");
const saving = ref(false);
const serverError = ref("");
const options = computed(() => stepComments.commentsOf(props.step.id));
const isValidComment = computed(() => comment.value.trim().length > 0 && comment.value.trim().length <= COMMENT_MAX);
const lengthRules = [(value: string) => value.trim().length <= COMMENT_MAX || COMMENT_MESSAGE];

// Datos de Aduana (N° de declaración y canal): al editar, lo que se está escribiendo; si no, lo guardado del house
const housesStore = useHousesStore();
const houseEdit = useHouseEditStore();
const customs = computed<CustomsData>(() => {
  const editing = !!houseEdit.form.id && Number(houseEdit.form.id) === Number(housesStore.house?.id);
  const source = editing ? houseEdit.form : housesStore.house;
  return { declaration: String(source?.nro_declaracion_aduana ?? ""), channel: String(source?.canal_aduana ?? "") };
});
// texto puesto desde Datos de Aduana: se actualiza solo mientras nadie lo cambie a mano
const autoFilled = ref("");
function fillFromCustoms() {
  if (comment.value.trim() && comment.value !== autoFilled.value) return;
  const text = customsComment(props.step.name, options.value, customs.value) ?? "";
  if (!text && comment.value !== autoFilled.value) return;
  comment.value = text;
  autoFilled.value = text;
}
// paso "Canal / N° de declaración": apenas hay canal o declaración, el comentario se abre y se llena solo
const customsStep = computed(() => isCustomsStep(props.step.name));
const alreadyCommented = (text: string) => props.step.comments.some((item) => item.comment.trim() === text.trim());
watch(
  [customs, () => props.step.comments],
  () => {
    if (!customsStep.value) return;
    if (adding.value) {
      // el house se guardó y el comentario de Aduana ya quedó registrado: se cierra el borrador
      if (comment.value === autoFilled.value && autoFilled.value && alreadyCommented(autoFilled.value)) close();
      else fillFromCustoms();
      return;
    }
    const line = customsDataLine(customs.value);
    if (line && can(houseScreen, "NUEVO") && !props.step.comments.some((item) => item.comment.includes(line))) void open();
  },
  { immediate: true, deep: true },
);

// abierto solo (Datos de Aduana): sin autofocus, para no quitarle el foco a quien está escribiendo la declaración
const openedByHand = ref(false);
async function open(byHand = false) {
  openedByHand.value = byHand;
  adding.value = true;
  // canal y declaración al instante; al llegar los predefinidos del paso se completa con el del canal
  fillFromCustoms();
  loadingOptions.value = true;
  serverError.value = (await stepComments.load(props.step.id)) ?? "";
  loadingOptions.value = false;
  fillFromCustoms();
}

function close() {
  adding.value = false;
  comment.value = "";
  autoFilled.value = "";
  serverError.value = "";
}

function appendPredefined(predefined: string) {
  const text = fillCustomsData(predefined, customs.value);
  const written = comment.value.trimEnd();
  comment.value = written ? `${written} ${text}` : text;
}

async function add() {
  if (saving.value || !isValidComment.value) return;
  saving.value = true;
  serverError.value = (await store.addComment(props.houseId, props.step.id, comment.value)) ?? "";
  saving.value = false;
  if (!serverError.value) close();
}

const withdrawConfirmText = (item: HouseTrackingComment) =>
  isLastSentComment(props.step, item)
    ? `¿Retirar este comentario y «${props.step.name}» del tracking del cliente?`
    : "¿Retirar este comentario del tracking del cliente?";

async function remove(item: HouseTrackingComment) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: "¿Eliminar este comentario?",
    text: isLastSentComment(props.step, item)
      ? `Es el último comentario enviado de «${props.step.name}»: el paso también se retirará del tracking del cliente.`
      : "Si ya estaba en el tracking, tu cliente deja de verlo.",
    showCancelButton: true,
    confirmButtonText: "Eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const reason = await store.deleteComment(props.houseId, item.id);
  if (reason) Swal.fire({ icon: "warning", text: reason });
}
</script>

<template>
  <v-form @submit.prevent="add">
    <v-sheet
      color="primary-soft"
      rounded="lg"
      class="d-flex flex-column ga-2 pa-3"
    >
      <div
        v-for="(item, index) in step.comments"
        :key="item.id"
        class="d-flex align-start ga-2"
      >
        <v-icon
          icon="mdi-comment-outline"
          size="16"
          class="mt-1"
        />
        <div class="flex-grow-1">
          <div class="d-flex flex-wrap align-center ga-2 text-body-small text-medium-emphasis">
            {{ stepDateTimeLabel(item.created_at, timeZone) }} · {{ item.author ?? "Usuario" }}
            <SendToTrackingButton
              :state="commentSendState(step, item)"
              :sent-at="item.sent_at"
              blocked-hint="Confirma el paso para enviar el comentario."
              confirm-text="¿Enviar este comentario al tracking del cliente?"
              :send="() => store.sendComment(houseId, item.id)"
              :withdraw-confirm-text="withdrawConfirmText(item)"
              :withdraw="() => store.withdrawComment(houseId, item.id)"
            />
            <span v-if="commentSendState(step, item) === 'blocked'">Primero debes confirmar</span>
          </div>
          <div class="text-body-medium text-break">
            {{ item.comment }}
          </div>
        </div>
        <v-btn
          v-if="can(houseScreen, 'ELIMINAR')"
          icon
          variant="text"
          size="x-small"
          :aria-label="`Eliminar comentario ${index + 1}`"
          @click="remove(item)"
        >
          <v-icon icon="mdi-delete-outline" />
          <v-tooltip
            activator="parent"
            location="top"
          >
            Eliminar comentario
          </v-tooltip>
        </v-btn>
      </div>
      <p
        v-if="!step.comments.length"
        class="text-body-small text-medium-emphasis"
      >
        Aún no hay comentarios en este paso.
      </p>
      <div
        v-if="!adding"
        class="d-flex justify-end"
      >
        <v-btn
          v-if="can(houseScreen, 'NUEVO')"
          color="primary"
          variant="outlined"
          size="small"
          prepend-icon="mdi-plus-circle-outline"
          class="text-none"
          @click="open(true)"
        >
          Agregar comentario
        </v-btn>
      </div>
      <template v-else>
        <v-progress-linear
          v-if="loadingOptions"
          indeterminate
          color="primary"
          aria-label="Cargando comentarios predefinidos"
        />
        <div
          v-else-if="options.length"
          class="d-flex flex-column ga-1"
        >
          <span class="text-body-small text-medium-emphasis">Toca un comentario predefinido para agregarlo al texto.</span>
          <div class="d-flex flex-wrap ga-2">
            <v-chip
              v-for="option in options"
              :key="option.id"
              size="small"
              variant="flat"
              color="primary"
              prepend-icon="mdi-plus"
              @click="appendPredefined(option.comment)"
            >
              {{ option.comment }}
            </v-chip>
          </div>
        </div>
        <p
          v-else-if="!serverError"
          class="text-body-small text-medium-emphasis"
        >
          Este paso no tiene comentarios predefinidos. Agrégalos en «Estatus del tracking».
        </p>
        <v-textarea
          v-model="comment"
          label="Comentario"
          :counter="COMMENT_MAX"
          :rules="lengthRules"
          rows="2"
          auto-grow
          density="compact"
          bg-color="surface"
          hide-details="auto"
          :autofocus="openedByHand"
        />
        <span
          v-if="autoFilled && comment === autoFilled"
          class="text-body-small text-medium-emphasis d-flex align-center ga-1"
        >
          <v-icon
            icon="mdi-information-outline"
            size="14"
          />
          Completado con los Datos de Aduana (canal y N° de declaración). Puedes cambiarlo antes de guardar.
        </span>
        <div class="d-flex flex-wrap align-center ga-2">
          <v-spacer />
          <v-btn
            variant="text"
            size="small"
            class="text-none"
            @click="close"
          >
            Cancelar
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            size="small"
            type="submit"
            class="text-none"
            :loading="saving"
            :disabled="!isValidComment"
          >
            Guardar
          </v-btn>
        </div>
        <v-alert
          v-if="serverError"
          type="warning"
          variant="tonal"
          density="compact"
          :text="serverError"
        />
      </template>
    </v-sheet>
  </v-form>
</template>
