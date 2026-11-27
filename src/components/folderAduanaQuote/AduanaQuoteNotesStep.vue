<script setup lang="ts">
import { ref } from "vue";
import { storeToRefs } from "pinia";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { NoteKind } from "@/types/aduanaQuote";

const SECTIONS: { kind: NoteKind; title: string; empty: string }[] = [
  { kind: "MAIN", title: "Notas principales", empty: "Sin notas principales." },
  { kind: "INCLUDES", title: "Se incluye", empty: "Nada marcado como incluido." },
  { kind: "EXCLUDES", title: "No incluye", empty: "Nada marcado como no incluido." },
];

const store = useAduanaQuoteStore();
const { notes, notesTouched, notesOutdated } = storeToRefs(store);
const newText = ref<Record<NoteKind, string>>({ MAIN: "", INCLUDES: "", EXCLUDES: "" });

function edit(kind: NoteKind, index: number, text: string) {
  notes.value[kind] = notes.value[kind].map((item, position) => (position === index ? text : item));
  notesTouched.value = true;
}

function remove(kind: NoteKind, index: number) {
  notes.value[kind] = notes.value[kind].filter((_, position) => position !== index);
  notesTouched.value = true;
}

function add(kind: NoteKind) {
  const text = newText.value[kind].trim();
  if (!text) return;
  notes.value[kind] = [...notes.value[kind], text];
  newText.value[kind] = "";
  notesTouched.value = true;
}
</script>

<template>
  <div>
    <v-alert
      v-if="notesOutdated"
      type="warning"
      variant="tonal"
      class="mb-3"
      text="Cambiaste servicios u opciones después de editar las notas. Revisa la vigencia y los servicios de estas listas, o usa Restablecer notas para generarlas de nuevo."
    />
    <div class="d-flex justify-end mb-2">
      <v-btn
        variant="text"
        prepend-icon="mdi-restore"
        @click="store.resetNotes()"
      >
        Restablecer notas
      </v-btn>
    </div>
    <v-row>
      <v-col
        v-for="section in SECTIONS"
        :key="section.kind"
        cols="12"
        md="4"
      >
        <v-card
          variant="outlined"
          class="pa-4 h-100"
        >
          <div class="text-title-small mb-3">
            {{ section.title }}
          </div>
          <p
            v-if="!notes[section.kind].length"
            class="text-body-small text-medium-emphasis mb-2"
          >
            {{ section.empty }}
          </p>
          <div
            v-for="(text, index) in notes[section.kind]"
            :key="`${section.kind}-${index}`"
            class="d-flex ga-1 align-start"
          >
            <v-textarea
              :model-value="text"
              rows="1"
              auto-grow
              counter="500"
              maxlength="500"
              variant="outlined"
              density="compact"
              @update:model-value="edit(section.kind, index, $event)"
            />
            <v-btn
              icon="mdi-delete"
              variant="text"
              size="small"
              color="error"
              aria-label="Quitar nota"
              @click="remove(section.kind, index)"
            />
          </div>
          <div class="d-flex ga-1 align-start mt-2">
            <v-text-field
              v-model="newText[section.kind]"
              label="Agregar nota"
              maxlength="500"
              variant="outlined"
              density="compact"
              @keydown.enter.prevent="add(section.kind)"
            />
            <v-btn
              icon="mdi-plus"
              variant="tonal"
              color="primary"
              aria-label="Agregar nota"
              @click="add(section.kind)"
            />
          </div>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>
