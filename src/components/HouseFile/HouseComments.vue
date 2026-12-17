<script setup lang="ts">
// Comentarios del house (debajo de Datos de Aduana). También se ven en la pestaña Comentarios de su máster.
import { computed, ref, watch } from "vue";
import Swal from "sweetalert2";
import { useHousesStore } from "@/stores/houses";
import { usePermissions } from "@/composables/usePermissions";
import { useHouseScreen } from "@/composables/useHouseScreen";
import { hasFailed } from "@/utils/request";
import ComentarioDialog, { type NuevoComentario } from "@/components/comun/ComentarioDialog.vue";
import type { ComentarioHouseFila } from "@/types/operaciones";

const props = defineProps<{ houseId: number }>();

const housesStore = useHousesStore();
const { can } = usePermissions();
const screen = useHouseScreen();
const canAdd = computed(() => can("listHouse", "NUEVO") || can(screen, "MODIFICAR"));

const comments = ref<ComentarioHouseFila[]>([]);
const loading = ref(false);
const notice = ref("");
const dialog = ref(false);
const saving = ref(false);

async function load() {
  if (!props.houseId) return;
  loading.value = true;
  const answer = await housesStore.listarComentariosHouse(props.houseId);
  comments.value = answer.estadoflag ? answer.data ?? [] : [];
  notice.value = hasFailed(answer) ? answer.mensaje || "No pudimos cargar los comentarios." : "";
  loading.value = false;
}

async function save(comentario: NuevoComentario) {
  saving.value = true;
  const answer = await housesStore.guardarComentarioHouse({
    id_house: props.houseId,
    id_entities: comentario.id_entitie,
    fecha: comentario.fecha,
    comentario: comentario.comentario,
  });
  saving.value = false;
  if (!answer.estadoflag) {
    await Swal.fire({ icon: "warning", text: answer.mensaje || "No pudimos guardar el comentario. Intenta de nuevo." });
    return;
  }
  dialog.value = false;
  await load();
}

watch(() => props.houseId, load, { immediate: true });
</script>

<template>
  <v-card
    tag="section"
    variant="flat"
    border
    rounded="lg"
    class="pa-3"
    aria-labelledby="house-comments-title"
  >
    <div class="d-flex align-center flex-wrap ga-2 mb-2">
      <h2
        id="house-comments-title"
        class="text-title-small font-weight-bold my-0"
      >
        Comentarios
      </h2>
      <v-spacer />
      <v-btn
        v-if="canAdd"
        color="primary"
        variant="flat"
        size="small"
        prepend-icon="mdi-comment-plus-outline"
        @click="dialog = true"
      >
        Nuevo comentario
      </v-btn>
    </div>
    <v-progress-linear
      v-if="loading"
      indeterminate
      color="primary"
      class="mb-2"
    />
    <v-alert
      v-if="notice"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-2"
      :text="notice"
    />
    <v-table
      v-if="comments.length"
      density="compact"
      class="house-comments__table"
    >
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Ejecutivo</th>
          <th>Comentario</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="comment in comments"
          :key="comment.id"
        >
          <td class="text-no-wrap">
            {{ comment.fecha }}
          </td>
          <td>{{ comment.ejecutivo }}</td>
          <td class="house-comments__text">
            {{ comment.comentario }}
          </td>
        </tr>
      </tbody>
    </v-table>
    <p
      v-else-if="!loading && !notice"
      class="text-body-small text-medium-emphasis my-1"
    >
      Este house aún no tiene comentarios.
    </p>

    <ComentarioDialog
      v-model="dialog"
      :saving="saving"
      subtitle="Este comentario también se verá en la pestaña Comentarios del expediente máster."
      @save="save"
    />
  </v-card>
</template>

<style scoped>
.house-comments__table :deep(thead th) {
  background: #eef2f6 !important;
  font-weight: 700 !important;
}
.house-comments__table :deep(tbody td) {
  font-size: 13px;
  vertical-align: top;
  padding-top: 6px !important;
  padding-bottom: 6px !important;
}
.house-comments__text {
  white-space: pre-line;
  word-break: break-word;
}
</style>
