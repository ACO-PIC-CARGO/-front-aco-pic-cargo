<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import { optionalWholeFrom } from "@/components/folderAduanaQuote/aduanaQuoteFieldRules";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import { NOTE_KINDS, type AduanaNote, type AduanaNoteForm, type NoteKind } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "aduanaNotes";
const TEXT_MAX = 500;
const headers = [
  { title: "Tipo", key: "kind", width: "16%" },
  { title: "Orden", key: "position", width: "8%" },
  { title: "Nota", key: "text" },
  { title: "Estado", key: "active", width: "12%" },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const { notes } = storeToRefs(store);
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const loading = shallowRef(false);
const kindFilter = shallowRef<NoteKind | null>(null);
const dialog = shallowRef(false);
const draft = ref<AduanaNoteForm>({ id: null, kind: "MAIN", text: "", position: 0, active: true });
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => draft.value.id !== null);
const visibleNotes = computed(() => (kindFilter.value ? notes.value.filter((note) => note.kind === kindFilter.value) : notes.value));
const kindTitle = (kind: NoteKind) => NOTE_KINDS.find((item) => item.value === kind)?.title ?? kind;
const emptyText = computed(() =>
  canCreate ? "Aún no hay notas predefinidas. Crea una con el botón Nueva nota." : "Aún no hay notas predefinidas.",
);
const textRules = [(value: string) => value.trim().length > 0 || "Escribe el texto de la nota."];
const positionRules = optionalWholeFrom(0, "El orden debe ser un número entero de 0 o más.");

async function load() {
  loading.value = true;
  const answer = await store.loadNotes();
  loading.value = false;
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar las notas", text: answer.mensaje });
}

async function persist() {
  const answer = await store.saveNote(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(note: AduanaNote | null) {
  const kind = note?.kind ?? kindFilter.value ?? "MAIN";
  draft.value = note
    ? { id: note.id, kind: note.kind, text: note.text, position: note.position, active: note.active }
    : { id: null, kind, text: "", position: notes.value.filter((item) => item.kind === kind).length + 1, active: true };
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function remove(note: AduanaNote) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: "¿Eliminar esta nota?",
    text: "Las cotizaciones nuevas ya no la cargarán. Las cotizaciones guardadas conservan su copia.",
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeNote(note.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó la nota", text: answer.mensaje });
  await load();
}

onMounted(load);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-chip-group
        v-model="kindFilter"
        color="primary"
        selected-class="text-primary"
      >
        <v-chip
          v-for="kind in NOTE_KINDS"
          :key="kind.value"
          :value="kind.value"
          filter
          variant="outlined"
        >
          {{ kind.title }}
        </v-chip>
      </v-chip-group>
      <v-spacer class="d-none d-sm-flex" />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openDialog(null)"
      >
        Nueva nota
      </v-btn>
    </div>

    <v-data-table
      :headers="headers"
      :items="visibleNotes"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando notas predefinidas…"
      :no-data-text="emptyText"
      class="elevation-1"
    >
      <template #[`item.kind`]="{ item }">
        {{ kindTitle(item.kind) }}
      </template>
      <template #[`item.active`]="{ item }">
        <v-chip
          :color="item.active ? 'success' : 'grey'"
          size="small"
          variant="tonal"
        >
          {{ item.active ? "Activa" : "Inactiva" }}
        </v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            v-if="canEdit"
            icon="mdi-pencil"
            variant="text"
            size="small"
            color="warning"
            aria-label="Editar nota"
            @click="openDialog(item)"
          />
          <v-btn
            v-if="canDelete"
            icon="mdi-delete"
            variant="text"
            size="small"
            color="error"
            aria-label="Eliminar nota"
            @click="remove(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
      max-width="600"
      :fullscreen="xs"
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar nota predefinida" : "Nueva nota predefinida" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-select
              id="aduana-note-kind"
              v-model="draft.kind"
              :items="NOTE_KINDS"
              label="Tipo"
            />
            <v-textarea
              id="aduana-note-text"
              v-model="draft.text"
              label="Texto"
              rows="3"
              auto-grow
              :rules="textRules"
              :counter="TEXT_MAX"
              :maxlength="TEXT_MAX"
            />
            <v-text-field
              id="aduana-note-position"
              v-model="draft.position"
              label="Orden"
              type="number"
              min="0"
              :rules="positionRules"
              hint="Orden en que aparece dentro de su tipo."
              persistent-hint
            />
            <v-switch
              v-model="draft.active"
              label="Activa"
              color="success"
              hide-details
            />
            <v-alert
              v-if="serverError"
              type="warning"
              variant="tonal"
              class="mt-4"
              :text="serverError"
            />
          </v-card-text>
          <v-card-actions class="px-6 pb-5">
            <v-spacer />
            <v-btn
              variant="text"
              @click="dialog = false"
            >
              Cancelar
            </v-btn>
            <v-btn
              type="submit"
              color="success"
              variant="flat"
              :loading="saving"
            >
              {{ isEditing ? "Guardar cambios" : "Crear nota" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
