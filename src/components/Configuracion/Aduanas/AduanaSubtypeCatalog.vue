<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import AduanaSubtypeSections from "@/components/Configuracion/Aduanas/AduanaSubtypeSections.vue";
import { cascadeDetail } from "@/components/Configuracion/Aduanas/aduanaSubtypeSections";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import type { AduanaSubtype, AduanaSubtypeForm } from "@/types/aduanaCatalog";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const SCREEN = "aduanaSubtypes";
const NAME_MAX = 100;
const KEEP_IT_HINT = "Si solo quieres dejar de usarlo por un tiempo, desactívalo.";

const store = useAduanaCatalogStore();
const { subtypes } = storeToRefs(store);
const { xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const selectedId = ref<number | null>(null);
const selected = computed(() => subtypes.value.find((item) => item.id === selectedId.value) ?? null);
const loading = shallowRef(false);
const dialog = shallowRef(false);
const draft = ref<AduanaSubtypeForm>({ id: null, name: "", active: true });
const form = useTemplateRef("form");
const { saving, serverError, save } = useDialogSave(dialog, form, persist);
const isEditing = computed(() => Boolean(draft.value.id));
const nameRules = [(value: string) => value.trim().length > 0 || "Escribe el nombre del subtipo."];
const emptyText = canCreate ? "Aún no hay subtipos. Pulsa Agregar para crear el primero." : "Aún no hay subtipos.";

const subtypeSummary = (item: AduanaSubtype) => {
  const detail = cascadeDetail(item.sections, item.concepts) || "Sin secciones";
  return item.active ? detail : `${detail} · Inactivo`;
};
const deleteWarning = (item: AduanaSubtype) => {
  const detail = cascadeDetail(item.sections, item.concepts);
  return detail ? `También se eliminarán ${detail}. ${KEEP_IT_HINT}` : KEEP_IT_HINT;
};

/** Reloads the list; keeps the chosen subtype, or picks the first one. */
async function load() {
  loading.value = true;
  const answer = await store.loadSubtypes();
  loading.value = false;
  if (hasFailed(answer)) {
    aduanaNotice("failure", { title: "No pudimos cargar los subtipos", text: answer.mensaje });
    return;
  }
  if (!selected.value) selectedId.value = subtypes.value[0]?.id ?? null;
}

async function persist() {
  const answer = await store.saveSubtype(draft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  if (!draft.value.id) selectedId.value = answer.data[0]?.id ?? selectedId.value;
  await load();
  return null;
}

async function openDialog(subtype: AduanaSubtype | null) {
  draft.value = subtype ? { id: subtype.id, name: subtype.name, active: subtype.active } : { id: null, name: "", active: true };
  serverError.value = "";
  dialog.value = true;
  await nextTick();
  form.value?.resetValidation();
}

async function toggleActive(subtype: AduanaSubtype) {
  const answer = await store.saveSubtype({ id: subtype.id, name: subtype.name, active: !subtype.active });
  if (answer.estadoflag) notifySuccess(`${subtype.active ? "Desactivamos" : "Activamos"} el subtipo ${subtype.name}.`);
  else aduanaNotice("failure", { title: `No se ${subtype.active ? "desactivó" : "activó"} el subtipo`, text: answer.mensaje });
  await load();
}

async function remove(subtype: AduanaSubtype) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Eliminar el subtipo «${subtype.name}»?`,
    text: deleteWarning(subtype),
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeSubtype(subtype.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó el subtipo", text: answer.mensaje });
  await load();
}

onMounted(load);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <v-row>
      <v-col
        cols="12"
        md="3"
      >
        <v-card variant="outlined">
          <div class="d-flex align-center ga-2 pr-3">
            <v-card-title class="text-title-medium font-weight-bold">
              Subtipos
            </v-card-title>
            <v-spacer />
            <v-btn
              v-if="canCreate"
              color="success"
              size="small"
              prepend-icon="mdi-plus"
              @click="openDialog(null)"
            >
              Agregar
            </v-btn>
          </div>
          <v-progress-linear
            v-if="loading"
            indeterminate
            color="primary"
          />
          <v-list
            density="compact"
            nav
            aria-label="Subtipos"
          >
            <v-list-item
              v-for="item in subtypes"
              :key="item.id"
              :active="item.id === selectedId"
              color="primary"
              :title="item.name"
              :subtitle="subtypeSummary(item)"
              @click="selectedId = item.id"
            >
              <template
                v-if="canEdit || canDelete"
                #append
              >
                <v-menu>
                  <template #activator="{ props: menu }">
                    <v-btn
                      v-bind="menu"
                      icon="mdi-dots-vertical"
                      variant="text"
                      size="small"
                      :aria-label="`Acciones de ${item.name}`"
                      @click.stop
                    />
                  </template>
                  <v-list density="compact">
                    <v-list-item
                      v-if="canEdit"
                      prepend-icon="mdi-pencil"
                      title="Editar"
                      @click="openDialog(item)"
                    />
                    <v-list-item
                      v-if="canEdit"
                      :prepend-icon="item.active ? 'mdi-toggle-switch-off-outline' : 'mdi-toggle-switch'"
                      :title="item.active ? 'Desactivar' : 'Activar'"
                      @click="toggleActive(item)"
                    />
                    <v-list-item
                      v-if="canDelete"
                      prepend-icon="mdi-delete"
                      title="Eliminar"
                      base-color="error"
                      @click="remove(item)"
                    />
                  </v-list>
                </v-menu>
              </template>
            </v-list-item>
          </v-list>
          <p
            v-if="!loading && !subtypes.length"
            class="text-body-medium text-medium-emphasis px-4 pb-4"
          >
            {{ emptyText }}
          </p>
        </v-card>
      </v-col>
      <v-col
        cols="12"
        md="9"
      >
        <AduanaSubtypeSections
          v-if="selected"
          :key="selected.id"
          :subtype="selected"
          @changed="load"
        />
        <v-alert
          v-else
          type="info"
          variant="tonal"
          :text="subtypes.length ? 'Elige un subtipo de la lista para ver y editar sus secciones.' : 'Crea un subtipo para agregarle secciones.'"
        />
      </v-col>
    </v-row>

    <v-dialog
      v-model="dialog"
      max-width="500"
      :fullscreen="xs"
    >
      <v-form
        ref="form"
        @submit.prevent="save"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditing ? "Editar subtipo" : "Nuevo subtipo" }}
          </v-card-title>
          <v-card-text class="px-6">
            <v-text-field
              id="aduana-subtype-name"
              v-model="draft.name"
              label="Nombre"
              :rules="nameRules"
              :counter="NAME_MAX"
              :maxlength="NAME_MAX"
            />
            <v-switch
              v-model="draft.active"
              label="Activo"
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
              {{ isEditing ? "Guardar cambios" : "Crear subtipo" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>
