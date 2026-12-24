<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { notifySuccess } from "@/utils/request";
import {
  deleteTemplate,
  listTemplates,
  PLACEHOLDERS,
  saveTemplate,
  type CustomsEmailTemplate,
} from "./houseCustomsApi";

// Ficheros > Pricing y Operaciones > Plantillas correo a aduana: las que se eligen en
// House > Documentos de Aduana > "Correo a sucursal de aduana".
const SCREEN = "houseCustomsEmailTemplate";
const headers = [
  { title: "Plantilla", key: "name" },
  { title: "Asunto", key: "subject" },
  { title: "Para", key: "to_emails" },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const templates = ref<CustomsEmailTemplate[]>([]);
const loading = shallowRef(false);
const search = ref("");
const dialog = shallowRef(false);
const viewing = ref<CustomsEmailTemplate | null>(null);
const empty = (): CustomsEmailTemplate => ({ id: null, name: "", to_emails: "", cc_emails: "", subject: "", body: "" });
const draft = ref<CustomsEmailTemplate>(empty());
const isEditing = computed(() => Boolean(draft.value.id));
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);

const EMAILS = /^\s*([^\s@,;]+@[^\s@,;]+\.[^\s@,;]+\s*([,;]\s*|$))*$/;
const required = (message: string) => (value: string) => value.trim().length > 0 || message;
const emailsRule = (value: string) => EMAILS.test(value ?? "") || "Escribe correos válidos, separados por coma.";
const lastField = ref<"subject" | "body">("body");

async function load() {
  loading.value = true;
  const answer = await listTemplates();
  loading.value = false;
  if (!answer.estadoflag) {
    void Swal.fire({ icon: "error", text: answer.mensaje });
    return;
  }
  // sin plantillas guardadas el servidor devuelve la de siempre (sin id): aquí solo las guardadas
  templates.value = answer.data.filter((template) => template.id);
}

async function persist() {
  const answer = await saveTemplate(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  void notifySuccess(answer.mensaje);
  await load();
  return null;
}

async function openDialog(template: CustomsEmailTemplate | null) {
  if (template) {
    draft.value = { ...template };
  } else {
    // nueva: parte del texto de siempre para no escribirlo desde cero
    const answer = templates.value.length ? null : await listTemplates();
    const base = answer?.data.find((row) => !row.id);
    draft.value = base ? { ...base, id: null, name: "" } : empty();
  }
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

function insertPlaceholder(key: string) {
  draft.value[lastField.value] = `${draft.value[lastField.value]}{${key}}`;
}

async function remove(template: CustomsEmailTemplate) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    titleText: `¿Eliminar la plantilla «${template.name}»?`,
    text: "Ya no se podrá elegir al enviar los documentos de aduana.",
    showCancelButton: true,
    confirmButtonText: "Eliminar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed || !template.id) return;
  const answer = await deleteTemplate(template.id);
  if (answer.estadoflag) void notifySuccess(answer.mensaje);
  else void Swal.fire({ icon: "warning", text: answer.mensaje });
  await load();
}

onMounted(load);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-text-field
        v-model="search"
        label="Buscar plantilla"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        class="hctc__search"
      />
      <v-spacer class="d-none d-sm-flex" />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openDialog(null)"
      >
        Nueva plantilla
      </v-btn>
    </div>

    <v-data-table
      :headers="headers"
      :items="templates"
      :search="search"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando plantillas…"
      no-data-text="Aún no hay plantillas. Mientras no crees una, el correo usa la plantilla de siempre."
      class="elevation-1"
    >
      <template #[`item.actions`]="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            icon="mdi-eye-outline"
            variant="text"
            size="small"
            color="primary"
            :aria-label="`Ver ${item.name}`"
            @click="viewing = item"
          />
          <v-btn
            v-if="canEdit"
            icon="mdi-pencil"
            variant="text"
            size="small"
            color="warning"
            :aria-label="`Editar ${item.name}`"
            @click="openDialog(item)"
          />
          <v-btn
            v-if="canDelete"
            icon="mdi-delete"
            variant="text"
            size="small"
            color="error"
            :aria-label="`Eliminar ${item.name}`"
            @click="remove(item)"
          />
        </div>
      </template>
    </v-data-table>

    <v-dialog
      v-model="dialog"
      max-width="760"
      :fullscreen="xs"
      scrollable
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar plantilla de correo a aduana" : "Nueva plantilla de correo a aduana" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-text-field
              v-model="draft.name"
              label="Nombre de la plantilla"
              :rules="[required('Escribe el nombre de la plantilla.')]"
              counter="120"
              maxlength="120"
            />
            <v-text-field
              v-model="draft.to_emails"
              label="Para"
              hint="Correo de la sucursal de aduana. Varios: sepáralos con coma."
              persistent-hint
              :rules="[emailsRule]"
              class="mb-2"
            />
            <v-text-field
              v-model="draft.cc_emails"
              label="CC"
              hint="Opcional. Varios: sepáralos con coma."
              persistent-hint
              :rules="[emailsRule]"
              class="mb-2"
            />
            <v-text-field
              v-model="draft.subject"
              label="Asunto predefinido"
              :rules="[required('Escribe el asunto del correo.')]"
              counter="250"
              maxlength="250"
              @focus="lastField = 'subject'"
            />
            <v-textarea
              v-model="draft.body"
              label="Mensaje predefinido"
              rows="6"
              auto-grow
              :rules="[required('Escribe el mensaje del correo.')]"
              @focus="lastField = 'body'"
            />
            <div class="hctc__vars">
              <span>Agregar dato del house en {{ lastField === "subject" ? "el asunto" : "el mensaje" }}:</span>
              <v-chip
                v-for="item in PLACEHOLDERS"
                :key="item.key"
                size="small"
                variant="outlined"
                color="primary"
                prepend-icon="mdi-plus"
                @click="insertPlaceholder(item.key)"
              >
                {{ item.label }}
              </v-chip>
            </div>
            <p class="text-medium-emphasis text-body-small mt-2">
              Al enviar, {nro_hbl}, {expediente} y {cliente} se reemplazan por los datos del house.
            </p>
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
              {{ isEditing ? "Guardar cambios" : "Crear plantilla" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>

    <v-dialog
      :model-value="viewing !== null"
      max-width="760"
      :fullscreen="xs"
      @update:model-value="viewing = null"
    >
      <v-card
        v-if="viewing"
        :title="viewing.name"
      >
        <v-card-text>
          <v-text-field
            label="Para"
            :model-value="viewing.to_emails || '—'"
            readonly
          />
          <v-text-field
            label="CC"
            :model-value="viewing.cc_emails || '—'"
            readonly
          />
          <v-text-field
            label="Asunto predefinido"
            :model-value="viewing.subject"
            readonly
          />
          <v-textarea
            label="Mensaje predefinido"
            :model-value="viewing.body"
            auto-grow
            readonly
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            variant="text"
            @click="viewing = null"
          >
            Cerrar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<style scoped>
.hctc__search {
  max-width: 360px;
}
.hctc__vars {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 0.875rem;
}
</style>
