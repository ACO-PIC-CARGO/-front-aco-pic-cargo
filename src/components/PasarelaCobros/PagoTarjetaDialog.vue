<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { usePasarelaCobrosStore } from "@/stores/pasarelaCobros";
import type { CobroIniciado } from "@/stores/pasarelaCobros";
import { createMicroform, createTransientToken, microformErrorMessage } from "@/plugins/cybersourceMicroform";
import type { Microform } from "@/plugins/cybersourceMicroform";

// Cobro con tarjeta dentro de ACO: los campos de número y CVV son de Cybersource (Flex Microform),
// así que la tarjeta nunca pasa por nuestro servidor ni se guarda.

const props = defineProps<{ codigo: string | null }>();
const emit = defineEmits<{ finished: [] }>();
const open = defineModel<boolean>({ default: false });

const store = usePasarelaCobrosStore();

type Paso = "cargando" | "tarjeta" | "pagando" | "resultado" | "error";
const paso = ref<Paso>("cargando");
const cobro = ref<CobroIniciado | null>(null);
const errorMessage = ref("");
const cardMessage = ref("");
const resultado = ref<{ pagado: boolean; rechazado: boolean; mensaje: string } | null>(null);
const expMonth = ref<string | null>(null);
const expYear = ref<string | null>(null);
const numberBox = ref<HTMLElement | null>(null);
const cvvBox = ref<HTMLElement | null>(null);
let microform: Microform | null = null;

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 15 }, (_, index) => String(thisYear + index));

const montoTexto = computed(() =>
  cobro.value ? `${cobro.value.moneda} ${Number(cobro.value.monto).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "",
);
const busy = computed(() => paso.value === "cargando" || paso.value === "pagando");

async function start() {
  if (!props.codigo) return;
  paso.value = "cargando";
  cobro.value = null;
  resultado.value = null;
  cardMessage.value = "";
  expMonth.value = null;
  expYear.value = null;
  microform = null;

  const response = await store.startCobro(props.codigo);
  if (!response.estadoflag || !response.data[0]) {
    errorMessage.value = response.mensaje || "No pudimos preparar el pago.";
    paso.value = "error";
    return;
  }
  cobro.value = response.data[0];
  try {
    microform = await createMicroform(cobro.value.captureContext);
    paso.value = "tarjeta";
    await nextTick();
    microform.createField("number", { placeholder: "Número de tarjeta" }).load(numberBox.value!);
    microform.createField("securityCode", { placeholder: "CVV" }).load(cvvBox.value!);
  } catch {
    errorMessage.value = "No pudimos cargar el formulario seguro del banco. Revisa tu conexión e intenta de nuevo.";
    paso.value = "error";
  }
}

watch(open, (isOpen) => {
  if (isOpen) start();
});

async function pay() {
  if (!microform || !cobro.value) return;
  if (!expMonth.value || !expYear.value) {
    cardMessage.value = "Elige el mes y el año de vencimiento.";
    return;
  }
  cardMessage.value = "";
  paso.value = "pagando";

  let token: string;
  try {
    token = await createTransientToken(microform, expMonth.value, expYear.value);
  } catch (error) {
    cardMessage.value = microformErrorMessage(error);
    paso.value = "tarjeta";
    return;
  }

  const response = await store.payCobro(cobro.value.codigo, token);
  const data = response.data[0];
  resultado.value = { pagado: Boolean(data?.pagado), rechazado: Boolean(data?.rechazado), mensaje: response.mensaje };
  paso.value = "resultado";
}

function close() {
  // Cerrar sin pagar deja el cobro libre para intentarlo de nuevo.
  if (paso.value === "tarjeta" && cobro.value) store.releaseCobro(cobro.value.codigo);
  open.value = false;
  emit("finished");
}
</script>

<template>
  <v-dialog v-model="open" max-width="520" persistent>
    <v-card>
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-credit-card-outline" />
        Cobrar con tarjeta
      </v-card-title>

      <v-card-text>
        <div v-if="cobro" class="pago-resumen mb-4">
          <div class="text-caption text-medium-emphasis">{{ cobro.codigo }}</div>
          <div class="text-body-1">{{ cobro.descripcion }}</div>
          <div class="text-h5 font-weight-bold">{{ montoTexto }}</div>
        </div>

        <div v-if="paso === 'cargando'" class="d-flex align-center ga-3 py-6">
          <v-progress-circular indeterminate color="primary" />
          <span>Preparando el formulario seguro del banco…</span>
        </div>

        <v-alert v-else-if="paso === 'error'" type="warning" variant="tonal" :text="errorMessage" />

        <template v-if="paso === 'tarjeta' || paso === 'pagando'">
          <label class="pago-label">Número de tarjeta</label>
          <div ref="numberBox" class="pago-campo" />
          <v-row dense class="mt-2">
            <v-col cols="4">
              <v-select v-model="expMonth" :items="MONTHS" label="Mes" variant="outlined" density="comfortable" hide-details :disabled="paso === 'pagando'" />
            </v-col>
            <v-col cols="4">
              <v-select v-model="expYear" :items="YEARS" label="Año" variant="outlined" density="comfortable" hide-details :disabled="paso === 'pagando'" />
            </v-col>
            <v-col cols="4">
              <div ref="cvvBox" class="pago-campo pago-campo--cvv" />
            </v-col>
          </v-row>
          <v-alert v-if="cardMessage" type="warning" variant="tonal" density="compact" class="mt-3" :text="cardMessage" />
          <div v-if="paso === 'pagando'" class="d-flex align-center ga-3 mt-4">
            <v-progress-circular indeterminate size="22" color="primary" />
            <span>Procesando el pago con el banco… no cierres esta ventana.</span>
          </div>
          <p class="text-caption text-medium-emphasis mt-3 d-flex align-center ga-1">
            <v-icon icon="mdi-lock-outline" size="14" />
            Los datos de la tarjeta van directo al banco. ACO no los guarda.
          </p>
        </template>

        <v-alert
          v-if="paso === 'resultado' && resultado"
          :type="resultado.pagado ? 'success' : resultado.rechazado ? 'error' : 'info'"
          variant="tonal"
          :title="resultado.pagado ? 'Pago aprobado' : resultado.rechazado ? 'Pago rechazado' : 'Pago sin confirmar'"
          :text="resultado.mensaje"
        />
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <template v-if="paso === 'tarjeta' || paso === 'pagando'">
          <v-btn variant="text" :disabled="busy" @click="close">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" :loading="paso === 'pagando'" @click="pay">Pagar {{ montoTexto }}</v-btn>
        </template>
        <template v-else>
          <v-btn v-if="paso === 'resultado' && resultado?.rechazado" variant="text" @click="start">Probar otra tarjeta</v-btn>
          <v-btn color="primary" variant="flat" :disabled="busy" @click="close">Cerrar</v-btn>
        </template>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.pago-resumen {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 8px;
  padding: 12px 16px;
}
.pago-label {
  display: block;
  font-size: 0.8rem;
  color: rgba(0, 0, 0, 0.6);
  margin-bottom: 4px;
}
.pago-campo {
  height: 48px;
  border: 1px solid rgba(0, 0, 0, 0.38);
  border-radius: 4px;
  padding: 12px;
  background: #fff;
}
.pago-campo--cvv {
  height: 48px;
}
</style>
