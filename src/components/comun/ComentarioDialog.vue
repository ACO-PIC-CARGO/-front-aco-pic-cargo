<script setup lang="ts">
// "Añadir comentario" del máster y del house: fecha de hoy, ejecutivo (trabajadores de la empresa) y comentario.
import { ref, watch } from "vue";
import moment from "moment-timezone";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { useStaffList } from "@/composables/useStaffList";
import { sessionUserIdOrEmpty } from "@/utils/sesion";

export interface NuevoComentario {
  fecha: string;
  id_entitie: number | null;
  comentario: string;
}

defineProps<{ saving?: boolean; subtitle?: string }>();
const emit = defineEmits<{ save: [comentario: NuevoComentario] }>();
const open = defineModel<boolean>({ default: false });

const REQUIRED = (value: unknown) => !!String(value ?? "").trim() || "Dato requerido";
const { staff, loading, notice, load } = useStaffList();
const form = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);
const comentario = ref<NuevoComentario>({ fecha: "", id_entitie: null, comentario: "" });

watch(open, (isOpen) => {
  if (!isOpen) return;
  const sessionEntity = sessionUserIdOrEmpty();
  comentario.value = {
    fecha: moment().format("YYYY-MM-DD"),
    id_entitie: sessionEntity === "" ? null : sessionEntity,
    comentario: "",
  };
  void load();
});

async function save() {
  if (!(await form.value?.validate())?.valid) return;
  emit("save", { ...comentario.value, comentario: comentario.value.comentario.trim() });
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="560"
    persistent
  >
    <v-card rounded="lg">
      <v-card-title class="d-flex align-center flex-wrap">
        Añadir comentario
        <v-spacer />
        <v-btn
          variant="text"
          icon="mdi-close"
          size="small"
          aria-label="Cerrar"
          @click="open = false"
        />
      </v-card-title>
      <v-card-subtitle
        v-if="subtitle"
        class="pb-2 text-wrap"
      >
        {{ subtitle }}
      </v-card-subtitle>
      <v-card-text>
        <v-form
          ref="form"
          :readonly="false"
          :disabled="false"
        >
          <FormatFecha
            v-model="comentario.fecha"
            label="Fecha"
            verflag
          />
          <v-alert
            v-if="notice"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-3"
            :text="notice"
          />
          <v-autocomplete
            v-model="comentario.id_entitie"
            label="Ejecutivo"
            :items="staff"
            item-title="nombrecompleto"
            item-value="id"
            :loading="loading"
            :placeholder="loading ? 'Cargando ejecutivos…' : 'Escribe para buscar'"
            no-data-text="No encontramos ese ejecutivo"
            :rules="[REQUIRED]"
          />
          <v-textarea
            v-model="comentario.comentario"
            label="Estado / Comentario"
            rows="4"
            auto-grow
            :rules="[REQUIRED]"
          />
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          variant="outlined"
          color="red"
          @click="open = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          :loading="saving"
          @click="save"
        >
          Guardar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
