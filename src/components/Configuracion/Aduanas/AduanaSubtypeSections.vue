<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { useDisplay } from "vuetify";
import AduanaSubtypeConceptDialog from "@/components/Configuracion/Aduanas/AduanaSubtypeConceptDialog.vue";
import {
  amountOf,
  conceptFormFrom,
  conceptsBySection,
  conceptsToSwitch,
  pruneSelection,
  type SectionSelection,
} from "@/components/Configuracion/Aduanas/aduanaSubtypeSections";
import { useDialogSave } from "@/composables/useDialogSave";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import type { AduanaSubtype, AduanaSubtypeConcept, AduanaSubtypeSection, AduanaSubtypeSectionForm } from "@/types/aduanaCatalog";
import type { Id } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";
import { hasFailed, notifySuccess } from "@/utils/request";

const props = defineProps<{ subtype: AduanaSubtype }>();
const emit = defineEmits<{ changed: [] }>();

const SCREEN = "aduanaSubtypes";
const NAME_MAX = 100;
const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const headers = [
  { title: "Concepto", key: "concept" },
  { title: "Multiplicador", key: "multiplier", sortable: false },
  { title: "Costo", key: "cost", align: "end" },
  { title: "Valor mínimo", key: "minimum", align: "end", sortable: false },
  { title: "Estado", key: "active", sortable: false },
  { title: "Acciones", key: "actions", sortable: false, align: "end" },
] as const;

const store = useAduanaCatalogStore();
const { smAndDown, xs } = useDisplay();
const { can } = usePermissions();
const canCreate = can(SCREEN, "NUEVO");
const canEdit = can(SCREEN, "MODIFICAR");
const canDelete = can(SCREEN, "ELIMINAR");

const loading = shallowRef(false);
// Kept per pane, not in the store: a late answer for a subtype the user already left must not replace this one's.
const sections = ref<AduanaSubtypeSection[]>([]);
const concepts = ref<AduanaSubtypeConcept[]>([]);
const grouped = computed(() => conceptsBySection(concepts.value));
const collapsed = ref(new Set<Id>());
const selection = ref<SectionSelection>({});
const selectedIds = computed(() => Object.values(selection.value).flat());
const moving = shallowRef(false);
const switching = shallowRef(false);
const selectedConcepts = computed(() => concepts.value.filter((concept) => selectedIds.value.includes(concept.id)));

const sectionDialog = shallowRef(false);
const sectionDraft = ref<AduanaSubtypeSectionForm>({ id: null, subtype_id: props.subtype.id, name: "", active: true });
const sectionForm = useTemplateRef("sectionForm");
const { saving: savingSection, serverError: sectionError, save: saveSection } = useDialogSave(
  sectionDialog,
  sectionForm,
  persistSection,
);
const isEditingSection = computed(() => Boolean(sectionDraft.value.id));
const sectionNameRules = [(value: string) => value.trim().length > 0 || "Escribe el nombre de la sección."];

const conceptDialog = shallowRef(false);
const editingConcept = ref<AduanaSubtypeConcept | null>(null);
const presetSectionId = ref<Id | null>(null);

const emptySectionsText = computed(() =>
  canCreate
    ? `«${props.subtype.name}» aún no tiene secciones. Pulsa Agregar sección para crear la primera, por ejemplo Aduana o Almacén.`
    : `«${props.subtype.name}» aún no tiene secciones.`,
);
const emptyConceptsText = (section: AduanaSubtypeSection) =>
  canCreate
    ? `«${section.name}» aún no tiene conceptos. Pulsa Agregar concepto o mueve conceptos desde otra sección.`
    : `«${section.name}» aún no tiene conceptos.`;
const sectionLabel = (section: AduanaSubtypeSection) => (section.active ? section.name : `${section.name} (inactiva)`);
const sectionDeleteWarning = (section: AduanaSubtypeSection) => {
  const keepIt = "Si solo quieres dejar de usarla por un tiempo, desactívala.";
  return section.concepts ? `También se eliminarán ${amountOf(section.concepts, "concepto", "conceptos")}. ${keepIt}` : keepIt;
};

/** Reloads sections and concepts; drops from the selection the concepts that are gone or changed section. */
async function load() {
  loading.value = true;
  const [sectionAnswer, conceptAnswer] = await Promise.all([
    store.loadSubtypeSections(props.subtype.id),
    store.loadSubtypeConcepts(props.subtype.id),
  ]);
  loading.value = false;
  sections.value = sectionAnswer.estadoflag ? sectionAnswer.data : [];
  concepts.value = conceptAnswer.estadoflag ? conceptAnswer.data : [];
  const failed = [sectionAnswer, conceptAnswer].find(hasFailed);
  if (failed) aduanaNotice("failure", { title: "No pudimos cargar las secciones", text: failed.mensaje });
  selection.value = pruneSelection(selection.value, concepts.value);
}

/** Reload after a change that alters the subtype's counts in the left list. */
async function refresh() {
  await load();
  emit("changed");
}

function toggleCollapsed(id: Id) {
  const next = new Set(collapsed.value);
  if (!next.delete(id)) next.add(id);
  collapsed.value = next;
}

async function openSectionDialog(section: AduanaSubtypeSection | null) {
  sectionDraft.value = section
    ? { id: section.id, subtype_id: section.subtype_id, name: section.name, active: section.active }
    : { id: null, subtype_id: props.subtype.id, name: "", active: true };
  sectionError.value = "";
  sectionDialog.value = true;
  await nextTick();
  sectionForm.value?.resetValidation();
}

async function persistSection() {
  const answer = await store.saveSubtypeSection(sectionDraft.value);
  if (!answer.estadoflag) return answer.mensaje;
  notifySuccess(answer.mensaje);
  await refresh();
  return null;
}

async function toggleSection(section: AduanaSubtypeSection) {
  const answer = await store.saveSubtypeSection({
    id: section.id,
    subtype_id: section.subtype_id,
    name: section.name,
    active: !section.active,
  });
  const scope = section.concepts ? ` y ${section.concepts === 1 ? "su concepto" : `sus ${section.concepts} conceptos`}` : "";
  if (answer.estadoflag) notifySuccess(`${section.active ? "Desactivamos" : "Activamos"} la sección ${section.name}${scope}.`);
  else aduanaNotice("failure", { title: `No se ${section.active ? "desactivó" : "activó"} la sección`, text: answer.mensaje });
  await load();
}

async function removeSection(section: AduanaSubtypeSection) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Eliminar la sección «${section.name}»?`,
    text: sectionDeleteWarning(section),
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeSubtypeSection(section.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó la sección", text: answer.mensaje });
  await refresh();
}

function openConceptDialog(concept: AduanaSubtypeConcept | null, sectionId: Id | null) {
  editingConcept.value = concept;
  presetSectionId.value = sectionId;
  conceptDialog.value = true;
}

async function toggleConcept(concept: AduanaSubtypeConcept) {
  const answer = await store.saveSubtypeConcept({ ...conceptFormFrom(concept), active: !concept.active });
  if (answer.estadoflag) notifySuccess(`${concept.active ? "Desactivamos" : "Activamos"} el concepto ${concept.concept}.`);
  else aduanaNotice("failure", { title: `No se ${concept.active ? "desactivó" : "activó"} el concepto`, text: answer.mensaje });
  await load();
}

const sectionSwitch = (section: AduanaSubtypeSection, active: boolean) =>
  conceptsToSwitch(grouped.value.get(section.id) ?? [], selection.value[section.id] ?? [], active);
const switchTitle = (section: AduanaSubtypeSection, active: boolean) => {
  const count = sectionSwitch(section, active).length;
  const scope = selection.value[section.id]?.length ? (count === 1 ? " seleccionado" : " seleccionados") : "";
  return `${active ? "Activar" : "Desactivar"} ${amountOf(count, "concepto", "conceptos")}${scope}`;
};

async function switchConcepts(targets: AduanaSubtypeConcept[], active: boolean) {
  switching.value = true;
  const answer = await store.setSubtypeConceptsActive(targets.map(({ id }) => id), active);
  if (answer.estadoflag) {
    notifySuccess(answer.mensaje);
    selection.value = {};
  } else {
    aduanaNotice("failure", { title: `No se ${active ? "activaron" : "desactivaron"} los conceptos`, text: answer.mensaje });
  }
  await load();
  switching.value = false;
}

async function removeConcept(concept: AduanaSubtypeConcept) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: `¿Eliminar el concepto «${concept.concept}»?`,
    text: "Si solo quieres dejar de usarlo por un tiempo, desactívalo.",
    confirm: "Sí, eliminar",
    cancel: "Cancelar",
  });
  if (!isConfirmed) return;
  const answer = await store.removeSubtypeConcept(concept.id);
  if (answer.estadoflag) notifySuccess(answer.mensaje);
  else aduanaNotice("failure", { title: "No se eliminó el concepto", text: answer.mensaje });
  await refresh();
}

async function moveSelected(section: AduanaSubtypeSection) {
  moving.value = true;
  const answer = await store.moveSubtypeConcepts(selectedIds.value, section.id);
  moving.value = false;
  if (answer.estadoflag) {
    notifySuccess(answer.mensaje);
    selection.value = {};
  } else {
    aduanaNotice("failure", { title: "No se movieron los conceptos", text: answer.mensaje });
  }
  await load();
}

onMounted(load);
</script>

<template>
  <v-card variant="outlined">
    <div class="d-flex flex-wrap align-center ga-3 px-4 py-4">
      <h2 class="text-title-medium font-weight-bold">
        {{ subtype.name }}
      </h2>
      <v-chip
        v-if="!subtype.active"
        color="grey"
        size="small"
        variant="tonal"
      >
        Inactivo
      </v-chip>
      <v-spacer />
      <v-btn
        v-if="canCreate"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="openSectionDialog(null)"
      >
        Agregar sección
      </v-btn>
    </div>
    <v-divider />
    <v-progress-linear
      v-if="loading"
      indeterminate
      color="primary"
    />

    <div class="d-flex flex-column ga-4 pa-4">
      <p
        v-if="!loading && !sections.length"
        class="text-body-medium text-medium-emphasis"
      >
        {{ emptySectionsText }}
      </p>
      <v-card
        v-for="section in sections"
        :key="section.id"
        variant="outlined"
      >
        <div class="d-flex flex-wrap align-center ga-2 px-2 py-2">
          <v-btn
            :icon="collapsed.has(section.id) ? 'mdi-chevron-right' : 'mdi-chevron-down'"
            variant="text"
            size="small"
            :aria-expanded="!collapsed.has(section.id)"
            :aria-controls="`aduana-section-${section.id}`"
            :aria-label="`${collapsed.has(section.id) ? 'Mostrar' : 'Ocultar'} la sección ${section.name}`"
            @click="toggleCollapsed(section.id)"
          />
          <h3
            class="text-title-small font-weight-bold"
            :class="{ 'text-medium-emphasis': !section.active }"
          >
            {{ section.name }}
          </h3>
          <span class="text-body-small text-medium-emphasis">
            {{ amountOf(section.concepts, "concepto", "conceptos") }}
          </span>
          <v-chip
            v-if="!section.active"
            color="grey"
            size="small"
            variant="tonal"
          >
            Inactiva
          </v-chip>
          <v-spacer />
          <v-btn
            v-if="canCreate"
            color="success"
            variant="tonal"
            size="small"
            prepend-icon="mdi-plus"
            @click="openConceptDialog(null, section.id)"
          >
            Agregar concepto
          </v-btn>
          <v-menu v-if="canEdit || canDelete">
            <template #activator="{ props: menu }">
              <v-btn
                v-bind="menu"
                icon="mdi-dots-vertical"
                variant="text"
                size="small"
                :aria-label="`Acciones de la sección ${section.name}`"
              />
            </template>
            <v-list density="compact">
              <v-list-item
                v-if="canEdit"
                prepend-icon="mdi-pencil"
                title="Editar sección"
                @click="openSectionDialog(section)"
              />
              <template v-if="canEdit">
                <v-list-item
                  v-for="active in [false, true]"
                  v-show="sectionSwitch(section, active).length"
                  :key="String(active)"
                  :prepend-icon="active ? 'mdi-check-all' : 'mdi-cancel'"
                  :title="switchTitle(section, active)"
                  :disabled="switching"
                  @click="switchConcepts(sectionSwitch(section, active), active)"
                />
              </template>
              <v-list-item
                v-if="canEdit"
                :prepend-icon="section.active ? 'mdi-toggle-switch-off-outline' : 'mdi-toggle-switch'"
                :title="`${section.active ? 'Desactivar' : 'Activar'} sección${section.concepts ? ' y sus conceptos' : ''}`"
                @click="toggleSection(section)"
              />
              <v-list-item
                v-if="canDelete"
                prepend-icon="mdi-delete"
                title="Eliminar sección"
                base-color="error"
                @click="removeSection(section)"
              />
            </v-list>
          </v-menu>
        </div>
        <v-expand-transition>
          <div
            v-show="!collapsed.has(section.id)"
            :id="`aduana-section-${section.id}`"
          >
            <v-divider />
            <v-data-table
              v-model="selection[section.id]"
              :show-select="canEdit"
              :headers="headers"
              :items="grouped.get(section.id) ?? []"
              item-value="id"
              :mobile="smAndDown"
              density="comfortable"
              :items-per-page="-1"
              hide-default-footer
              :no-data-text="emptyConceptsText(section)"
            >
              <template #[`item.concept`]="{ item }">
                <span class="font-weight-medium">{{ item.concept }}</span>
              </template>
              <template #[`item.multiplier`]="{ item }">
                {{ item.multiplier ?? item.multiplier_code }}
              </template>
              <template #[`item.cost`]="{ item }">
                <span class="text-no-wrap">{{ MONEY.format(Number(item.cost)) }}</span>
              </template>
              <template #[`item.minimum`]="{ item }">
                <span
                  v-if="item.use_minimum"
                  class="text-no-wrap"
                >{{ MONEY.format(Number(item.minimum)) }}</span>
                <span
                  v-else
                  class="text-medium-emphasis"
                >No aplica</span>
              </template>
              <template #[`item.active`]="{ item }">
                <v-chip
                  :color="item.active ? 'success' : 'grey'"
                  size="small"
                  variant="tonal"
                >
                  {{ item.active ? "Activo" : "Inactivo" }}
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
                    :aria-label="`Editar ${item.concept}`"
                    @click="openConceptDialog(item, item.section_id)"
                  />
                  <v-btn
                    v-if="canEdit"
                    :icon="item.active ? 'mdi-toggle-switch' : 'mdi-toggle-switch-off-outline'"
                    variant="text"
                    size="small"
                    :color="item.active ? 'success' : 'grey'"
                    :aria-label="`${item.active ? 'Desactivar' : 'Activar'} ${item.concept}`"
                    @click="toggleConcept(item)"
                  />
                  <v-btn
                    v-if="canDelete"
                    icon="mdi-delete"
                    variant="text"
                    size="small"
                    color="error"
                    :aria-label="`Eliminar ${item.concept}`"
                    @click="removeConcept(item)"
                  />
                </div>
              </template>
            </v-data-table>
          </div>
        </v-expand-transition>
      </v-card>
    </div>

    <div
      v-if="selectedIds.length"
      class="move-bar d-flex flex-wrap align-center ga-3 px-4 py-3"
      role="region"
      aria-label="Conceptos seleccionados"
    >
      <span class="font-weight-medium">{{ amountOf(selectedIds.length, "seleccionado", "seleccionados") }}</span>
      <v-spacer />
      <v-btn
        v-for="active in [false, true]"
        v-show="conceptsToSwitch(selectedConcepts, [], active).length"
        :key="String(active)"
        :color="active ? 'success' : 'grey-darken-2'"
        variant="tonal"
        :prepend-icon="active ? 'mdi-toggle-switch' : 'mdi-toggle-switch-off-outline'"
        :loading="switching"
        @click="switchConcepts(conceptsToSwitch(selectedConcepts, [], active), active)"
      >
        {{ active ? "Activar" : "Desactivar" }}
      </v-btn>
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn
            v-bind="menu"
            color="primary"
            prepend-icon="mdi-folder-move-outline"
            append-icon="mdi-menu-down"
            :loading="moving"
          >
            Mover a sección
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item
            v-for="section in sections"
            :key="section.id"
            :title="sectionLabel(section)"
            @click="moveSelected(section)"
          />
        </v-list>
      </v-menu>
      <v-btn
        variant="text"
        @click="selection = {}"
      >
        Quitar selección
      </v-btn>
    </div>

    <v-dialog
      v-model="sectionDialog"
      max-width="500"
      :fullscreen="xs"
    >
      <v-form
        ref="sectionForm"
        @submit.prevent="saveSection"
      >
        <v-card>
          <v-card-title class="pt-5 px-6">
            {{ isEditingSection ? "Editar sección" : "Nueva sección" }}
          </v-card-title>
          <v-card-subtitle class="px-6">
            {{ subtype.name }}
          </v-card-subtitle>
          <v-card-text class="px-6">
            <v-text-field
              id="aduana-subtype-section-name"
              v-model="sectionDraft.name"
              label="Nombre"
              :rules="sectionNameRules"
              :counter="NAME_MAX"
              :maxlength="NAME_MAX"
            />
            <v-switch
              v-model="sectionDraft.active"
              label="Activa"
              color="success"
              hide-details
            />
            <v-alert
              v-if="sectionError"
              type="warning"
              variant="tonal"
              class="mt-4"
              :text="sectionError"
            />
          </v-card-text>
          <v-card-actions class="px-6 pb-5">
            <v-spacer />
            <v-btn
              variant="text"
              @click="sectionDialog = false"
            >
              Cancelar
            </v-btn>
            <v-btn
              type="submit"
              color="success"
              variant="flat"
              :loading="savingSection"
            >
              {{ isEditingSection ? "Guardar cambios" : "Crear sección" }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>

    <AduanaSubtypeConceptDialog
      v-model="conceptDialog"
      :sections="sections"
      :concept="editingConcept"
      :preset-section-id="presetSectionId"
      @saved="refresh"
    />
  </v-card>
</template>

<style scoped>
.move-bar {
  position: sticky;
  bottom: 0;
  z-index: 1;
  background: rgb(var(--v-theme-surface));
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
