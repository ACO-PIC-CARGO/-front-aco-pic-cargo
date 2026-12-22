<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import { storeToRefs } from "pinia";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { Id, NoteKind } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";
import AduanaQuotePairPreview from "./AduanaQuotePairPreview.vue";
import AduanaQuotePreview from "./AduanaQuotePreview.vue";
import { required } from "./aduanaQuoteFieldRules";

const SECTIONS: { kind: NoteKind; title: string }[] = [
  { kind: "MAIN", title: "Notas Principales" },
  { kind: "INCLUDES", title: "Se incluye" },
  { kind: "EXCLUDES", title: "No Se Incluye" },
];

/** The Pricing quote this one is unified with: the preview is then Pricing's, as the client gets both together. */
const { pricingQuoteId = null, canUnify = false } = defineProps<{ pricingQuoteId?: Id | null; canUnify?: boolean }>();
const emit = defineEmits<{ unify: [] }>();

const store = useAduanaQuoteStore();
const { readonly, notes, notesTouched, notesOutdated } = storeToRefs(store);
const opened = shallowRef<NoteKind[]>([]);
const adding = shallowRef(false);
const previewing = shallowRef(false);
const kind = shallowRef<NoteKind>("MAIN");
const text = shallowRef("");
const form = useTemplateRef("form");
const kindTitle = computed(() => SECTIONS.find((section) => section.kind === kind.value)?.title);

function change(target: NoteKind, texts: string[]) {
  notes.value[target] = texts;
  notesTouched.value = true;
}

const edit = (target: NoteKind, index: number, value: string) =>
  change(
    target,
    notes.value[target].map((item, position) => (position === index ? value : item)),
  );

const remove = (target: NoteKind, index: number) =>
  change(
    target,
    notes.value[target].filter((_, position) => position !== index),
  );

async function openNew(target: NoteKind) {
  kind.value = target;
  text.value = "";
  adding.value = true;
  await nextTick();
  form.value?.resetValidation();
}

function openPreview() {
  previewing.value = true;
}

async function askToUnify() {
  if (!canUnify) return openPreview();
  const { isConfirmed, isDenied } = await aduanaNotice("link", {
    title: "¿Deseas unificar la cotización con Pricing?",
    confirm: "Sí, unificar",
    deny: "Por ahora no",
    showCloseButton: false,
  });
  if (isConfirmed) emit("unify");
  if (isDenied) openPreview();
}

defineExpose({ openPreview });

async function add() {
  if (!(await form.value?.validate())?.valid) return;
  change(kind.value, [...notes.value[kind.value], text.value.trim()]);
  if (!opened.value.includes(kind.value)) opened.value = [...opened.value, kind.value];
  adding.value = false;
}
</script>

<template>
  <v-card class="pa-4">
    <v-alert
      v-if="notesOutdated"
      type="warning"
      variant="tonal"
      class="mb-3"
      text="Cambiaste conceptos u opciones después de editar las notas. Revisa la vigencia, las secciones y los conceptos de estas listas, o usa Restablecer notas para generarlas de nuevo."
    />
    <div
      v-if="!readonly"
      class="d-flex flex-wrap align-center mb-3"
    >
      Añadir nueva Nota
      <v-btn
        variant="text"
        icon
        color="primary"
        aria-label="Añadir una nota principal"
        @click="openNew('MAIN')"
      >
        <v-icon>mdi-plus</v-icon>
      </v-btn>
      <v-spacer />
      <v-btn
        variant="text"
        prepend-icon="mdi-restore"
        @click="store.resetNotes()"
      >
        Restablecer notas
      </v-btn>
    </div>
    <v-expansion-panels
      v-model="opened"
      multiple
    >
      <v-expansion-panel
        v-for="section in SECTIONS"
        :key="section.kind"
        :value="section.kind"
        class="my-2"
      >
        <v-expansion-panel-title>
          <span class="d-inline-flex align-center">
            {{ section.title }}
            <v-btn
              v-if="section.kind !== 'MAIN' && !readonly"
              variant="text"
              icon
              color="success"
              size="x-small"
              class="ml-2"
              :aria-label="`Añadir una nota en ${section.title}`"
              @click.stop="openNew(section.kind)"
            >
              <v-icon>mdi-plus</v-icon>
            </v-btn>
          </span>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <p v-if="!notes[section.kind].length">
            Aún no hay notas en esta sección.
            <template v-if="!readonly">
              Añádelas con el botón +.
            </template>
          </p>
          <v-table
            v-else
            density="compact"
          >
            <thead>
              <tr>
                <th>#</th>
                <th class="text-center">
                  Descripción
                </th>
                <th v-if="!readonly" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(note, index) in notes[section.kind]"
                :key="`${section.kind}-${index}`"
              >
                <td class="notes__number">
                  {{ index + 1 }}
                </td>
                <td>
                  <v-textarea
                    :model-value="note"
                    density="compact"
                    rows="1"
                    auto-grow
                    maxlength="500"
                    :aria-label="`Nota ${index + 1} de ${section.title}`"
                    @update:model-value="edit(section.kind, index, $event)"
                  />
                </td>
                <td
                  v-if="!readonly"
                  class="notes__number"
                >
                  <v-btn
                    variant="text"
                    icon
                    color="red"
                    size="x-small"
                    aria-label="Quitar nota"
                    @click="remove(section.kind, index)"
                  >
                    <v-icon>mdi-delete</v-icon>
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <div class="text-end mt-3">
      <v-btn
        color="#3363A2"
        @click="askToUnify"
      >
        PREVIEW COTIZACIÓN
      </v-btn>
    </div>
    <AduanaQuotePairPreview
      v-if="pricingQuoteId"
      v-model="previewing"
      :pricing-quote-id="pricingQuoteId"
    />
    <AduanaQuotePreview
      v-else
      v-model="previewing"
    />

    <v-dialog
      v-model="adding"
      persistent
      max-width="460"
    >
      <v-form
        ref="form"
        @submit.prevent="add"
      >
        <v-card>
          <v-card-title class="d-flex align-center flex-wrap">
            Registro de nueva nota - {{ kindTitle }}
            <v-spacer />
            <v-btn
              variant="text"
              icon
              aria-label="Cerrar"
              @click="adding = false"
            >
              <v-icon>mdi-close</v-icon>
            </v-btn>
          </v-card-title>
          <v-card-text>
            <v-text-field
              v-model="text"
              label="Descripción Nota Nueva"
              maxlength="500"
              :rules="required('Escribe la nota.')"
            />
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn
              type="submit"
              color="success"
            >
              Agregar Nueva nota
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-form>
    </v-dialog>
  </v-card>
</template>

<style scoped>
.notes__number {
  width: 60px;
}
</style>
