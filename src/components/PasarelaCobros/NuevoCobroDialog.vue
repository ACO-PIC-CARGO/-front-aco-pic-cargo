<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Swal from "sweetalert2";
import { notifySuccess } from "@/utils/request";
import { usePasarelaCobrosStore } from "@/stores/pasarelaCobros";
import type { NuevoCobro } from "@/stores/pasarelaCobros";

const props = defineProps<{ monedas: string[] }>();
const emit = defineEmits<{ created: [codigo: string] }>();
const open = defineModel<boolean>({ default: false });

const store = usePasarelaCobrosStore();
const form = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);
const saving = ref(false);

const empty = (): NuevoCobro => ({
  descripcion: "",
  cliente_nombre: "",
  cliente_correo: "",
  referencia: "",
  monto: "",
  moneda: props.monedas[0] ?? "USD",
});
const cobro = ref<NuevoCobro>(empty());

watch(open, (isOpen) => {
  if (isOpen) cobro.value = empty();
});

const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const rules = {
  descripcion: [(value: string) => !!value?.trim() || "Escribe qué se está cobrando."],
  monto: [
    (value: string) => !!value?.trim() || "Escribe el monto.",
    (value: string) => (AMOUNT_PATTERN.test(value.trim()) && Number(value) > 0) || "Usa solo números, con punto y hasta 2 decimales (ej. 150.50).",
  ],
  correo: [(value: string) => !value?.trim() || EMAIL_PATTERN.test(value.trim()) || "El correo no es válido."],
};

const monedaItems = computed(() => props.monedas);

async function save() {
  const result = await form.value?.validate();
  if (!result?.valid) return;
  saving.value = true;
  const response = await store.createCobro({ ...cobro.value, monto: cobro.value.monto.trim() });
  saving.value = false;
  if (!response.estadoflag) {
    await Swal.fire({ icon: "warning", title: "No se creó el cobro", text: response.mensaje });
    return;
  }
  notifySuccess(response.mensaje);
  open.value = false;
  emit("created", response.data[0]!.codigo);
}
</script>

<template>
  <v-dialog v-model="open" max-width="560" :persistent="saving">
    <v-card>
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-credit-card-plus-outline" />
        Nuevo cobro con tarjeta
      </v-card-title>
      <v-card-text>
        <v-form ref="form" @submit.prevent="save">
          <v-text-field
            v-model="cobro.descripcion"
            label="¿Qué se cobra? *"
            placeholder="Ej. Flete marítimo expediente 1234"
            :rules="rules.descripcion"
            maxlength="255"
            variant="outlined"
            density="comfortable"
          />
          <v-row dense>
            <v-col cols="12" sm="4">
              <v-select
                v-model="cobro.moneda"
                :items="monedaItems"
                label="Moneda *"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="8">
              <v-text-field
                v-model="cobro.monto"
                label="Monto *"
                inputmode="decimal"
                placeholder="150.50"
                :rules="rules.monto"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
          </v-row>
          <v-text-field
            v-model="cobro.cliente_nombre"
            label="Cliente (nombre del titular)"
            maxlength="150"
            variant="outlined"
            density="comfortable"
          />
          <v-text-field
            v-model="cobro.cliente_correo"
            label="Correo del cliente"
            type="email"
            maxlength="150"
            :rules="rules.correo"
            variant="outlined"
            density="comfortable"
          />
          <v-text-field
            v-model="cobro.referencia"
            label="Documento de referencia (factura, expediente…)"
            maxlength="60"
            variant="outlined"
            density="comfortable"
          />
          <p class="text-body-2 text-medium-emphasis">
            El monto queda fijo al crear el cobro. Después podrás cobrarlo con tarjeta desde el listado.
          </p>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" :disabled="saving" @click="open = false">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" @click="save">Crear cobro</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
