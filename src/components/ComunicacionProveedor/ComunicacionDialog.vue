<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from "vue";
import { useDisplay } from "vuetify";
import moment from "moment";
import Swal from "sweetalert2";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import ProveedorPickerDialog from "@/components/comun/ProveedorPickerDialog.vue";
import { notifySuccess } from "@/utils/request";
import { MEDIOS, buscarProveedores, guardarComunicacion } from "./comunicacionProveedor";
import type { Comunicacion, ContactoProveedor, FormComunicacion, ProveedorBuscado } from "./comunicacionProveedor";

// Nueva / editar comunicación con un proveedor: proveedor (de la lista o uno nuevo), medio, fecha y hora,
// con quién se habló (sus contactos o cualquier nombre), teléfono y qué se habló.
const open = defineModel<boolean>({ required: true });
const props = defineProps<{ comunicacion: Comunicacion | null; canCreateProvider: boolean }>();
const emit = defineEmits<{ guardado: [] }>();

const { smAndDown } = useDisplay();
const form = useTemplateRef<{ validate: () => Promise<{ valid: boolean }> }>("form");
const buscando = ref(false);
const guardando = ref(false);
const intento = ref(false);
const hoy = () => moment().format("YYYY-MM-DD");

const vacio = (): FormComunicacion => ({
  id: null,
  proveedor: null,
  medio: "LLAMADA",
  fecha: hoy(),
  hora: moment().format("HH:mm"),
  contacto: "",
  telefono: "",
  comentario: "",
});
const datos = reactive<FormComunicacion>(vacio());

const titulo = computed(() => (datos.id ? `Editar comunicación ${props.comunicacion?.codigo ?? ""}` : "Nueva comunicación con proveedor"));
const contactos = computed<ContactoProveedor[]>(() => datos.proveedor?.contactos ?? []);
const requerido = (texto: string) => (v: unknown) => !!String(v ?? "").trim() || texto;
const errorProveedor = computed(() => (intento.value && !datos.proveedor ? "Elige el proveedor con el que te comunicaste." : ""));
const reglaHora = (v: string) => {
  if (!/^\d{2}:\d{2}$/.test(v ?? "")) return "Indica la hora.";
  if (datos.fecha && moment(`${datos.fecha} ${v}`, "YYYY-MM-DD HH:mm").isAfter(moment().add(5, "minutes"))) return "No puede ser una hora futura.";
  return true;
};

// al editar, se vuelve a pedir el proveedor para tener sus contactos
watch(open, async (abierto) => {
  if (!abierto) return;
  intento.value = false;
  const c = props.comunicacion;
  Object.assign(datos, vacio());
  if (!c) return;
  const [fecha, hora] = c.fecha.split(" ");
  Object.assign(datos, {
    id: c.id,
    proveedor: { id: c.id_proveedor, nombrecompleto: c.proveedor, correlativo: c.correlativo_proveedor, documento: null,
      tipo_proveedor: c.tipo_proveedor, pais: null, telefono: null, contactos: [] },
    medio: c.medio,
    fecha,
    hora: hora ?? "00:00",
    contacto: c.contacto ?? "",
    telefono: c.telefono ?? "",
    comentario: c.comentario,
  });
  const r = await buscarProveedores({ id: c.id_proveedor, page: 1, limit: 1 });
  if (r.estadoflag && r.data[0] && datos.id === c.id) datos.proveedor = r.data[0];
}, { immediate: true });

function elegirProveedor(p: ProveedorBuscado) {
  const cambio = datos.proveedor?.id !== p.id;
  datos.proveedor = p;
  if (!cambio) return;
  // un solo contacto: se propone; el teléfono, el del contacto o el del proveedor
  const unico = p.contactos.length === 1 ? p.contactos[0]! : null;
  datos.contacto = unico?.nombre ?? "";
  datos.telefono = unico?.telefono ?? p.telefono ?? "";
}
function alElegirContacto(valor: string | ContactoProveedor | null) {
  const nombre = typeof valor === "string" ? valor : valor?.nombre ?? "";
  datos.contacto = nombre;
  const c = contactos.value.find((x) => x.nombre === nombre);
  if (c?.telefono) datos.telefono = c.telefono;
}

async function guardar() {
  intento.value = true;
  const { valid } = (await form.value?.validate()) ?? { valid: false };
  if (!valid || !datos.proveedor || guardando.value) return;
  guardando.value = true;
  const r = await guardarComunicacion(datos);
  guardando.value = false;
  if (!r.estadoflag) {
    void Swal.fire({ icon: "warning", title: "No se guardó la comunicación", text: r.mensaje });
    return;
  }
  void notifySuccess(r.mensaje || "Comunicación guardada.");
  open.value = false;
  emit("guardado");
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="760"
    :fullscreen="smAndDown"
    :persistent="guardando"
    scrollable
  >
    <v-card class="comd">
      <v-card-title class="comd__head d-flex align-center flex-wrap">
        <span class="comd__icono"><v-icon size="22">mdi-phone-message-outline</v-icon></span>
        <span class="comd__titulo">{{ titulo }}</span>
        <v-spacer />
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="open = false"
        />
      </v-card-title>
      <v-divider />
      <v-card-text>
        <v-form
          ref="form"
          @submit.prevent="guardar"
        >
          <!-- proveedor -->
          <p class="comd__label">
            Proveedor <span class="text-error">*</span>
          </p>
          <button
            type="button"
            class="comd__proveedor"
            :class="{ 'comd__proveedor--error': errorProveedor }"
            :disabled="guardando"
            @click="buscando = true"
          >
            <v-icon
              size="22"
              color="primary"
            >
              mdi-domain
            </v-icon>
            <span
              v-if="datos.proveedor"
              class="comd__proveedor-texto"
            >
              <strong>{{ datos.proveedor.nombrecompleto }}</strong>
              <small>
                {{ [datos.proveedor.correlativo, datos.proveedor.tipo_proveedor].filter(Boolean).join(" · ") }}
              </small>
            </span>
            <span
              v-else
              class="comd__proveedor-vacio"
            >Elige un proveedor de la lista o crea uno nuevo</span>
            <span class="comd__proveedor-accion">
              <v-icon size="18">mdi-magnify</v-icon>
              {{ datos.proveedor ? "Cambiar" : "Buscar" }}
            </span>
          </button>
          <p
            v-if="errorProveedor"
            class="comd__error"
          >
            {{ errorProveedor }}
          </p>

          <!-- medio -->
          <p class="comd__label comd__label--sep">
            ¿Por qué medio? <span class="text-error">*</span>
          </p>
          <v-chip-group
            v-model="datos.medio"
            mandatory
            class="comd__medios"
          >
            <v-chip
              v-for="m in MEDIOS"
              :key="m.value"
              :value="m.value"
              :prepend-icon="m.icono"
              :variant="datos.medio === m.value ? 'flat' : 'outlined'"
              :color="m.color"
              :disabled="guardando"
              filter
            >
              {{ m.title }}
            </v-chip>
          </v-chip-group>

          <v-row
            density="compact"
            class="mt-2"
          >
            <v-col
              cols="12"
              sm="6"
            >
              <FormatFecha
                v-model="datos.fecha"
                label="Fecha *"
                outlined
                density="comfortable"
                prepend-inner-icon="mdi-calendar"
                :max="hoy()"
                :disabled="guardando"
                :rules="[requerido('Indica la fecha.')]"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-text-field
                v-model="datos.hora"
                label="Hora *"
                type="time"
                variant="outlined"
                density="comfortable"
                prepend-inner-icon="mdi-clock-outline"
                :disabled="guardando"
                :rules="[reglaHora]"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-combobox
                :model-value="datos.contacto"
                :items="contactos"
                item-title="nombre"
                :return-object="false"
                label="¿Con quién hablaste?"
                placeholder="Elige un contacto o escribe el nombre"
                variant="outlined"
                density="comfortable"
                prepend-inner-icon="mdi-account-outline"
                clearable
                :disabled="guardando"
                :hint="contactos.length ? `${contactos.length} contacto(s) registrados en el proveedor` : 'El proveedor no tiene contactos registrados: escribe el nombre'"
                persistent-hint
                @update:model-value="alElegirContacto"
              >
                <template #item="{ props: itemProps, item }">
                  <v-list-item
                    v-bind="itemProps"
                    :subtitle="[item.cargo, item.telefono].filter(Boolean).join(' · ')"
                  />
                </template>
              </v-combobox>
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-text-field
                v-model="datos.telefono"
                label="Teléfono / correo usado"
                variant="outlined"
                density="comfortable"
                prepend-inner-icon="mdi-card-account-phone-outline"
                maxlength="60"
                :disabled="guardando"
              />
            </v-col>
            <v-col cols="12">
              <v-textarea
                v-model="datos.comentario"
                label="¿Qué se habló? *"
                placeholder="Ej.: Confirmó tarifa de flete, envía la cotización mañana."
                variant="outlined"
                rows="4"
                auto-grow
                counter="4000"
                maxlength="4000"
                :disabled="guardando"
                :rules="[requerido('Escribe qué se habló con el proveedor.')]"
              />
            </v-col>
          </v-row>
        </v-form>
      </v-card-text>
      <v-divider />
      <v-card-actions class="comd__acciones">
        <span
          v-if="guardando"
          class="text-body-small text-medium-emphasis"
        >Guardando la comunicación…</span>
        <v-spacer />
        <v-btn
          variant="text"
          :disabled="guardando"
          @click="open = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          prepend-icon="mdi-content-save-outline"
          :loading="guardando"
          @click="guardar"
        >
          Guardar
        </v-btn>
      </v-card-actions>
    </v-card>
    <ProveedorPickerDialog
      v-model="buscando"
      :can-create="canCreateProvider"
      @select="elegirProveedor"
    />
  </v-dialog>
</template>

<style scoped>
.comd__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
}
.comd__icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #e8effd;
  color: #1d4ed8;
}
.comd__titulo {
  font-weight: 700;
  white-space: normal;
}
.comd__label {
  margin: 0 0 6px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #334155;
}
.comd__label--sep {
  margin-top: 20px;
}
.comd__proveedor {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 60px;
  padding: 10px 14px;
  border: 1px solid rgb(0 0 0 / 38%);
  border-radius: 8px;
  background: #fff;
  text-align: left;
}
.comd__proveedor:hover,
.comd__proveedor:focus-visible {
  border-color: rgb(var(--v-theme-primary));
}
.comd__proveedor--error {
  border-color: rgb(var(--v-theme-error));
}
.comd__proveedor-texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}
.comd__proveedor-texto small {
  color: #64748b;
}
.comd__proveedor-vacio {
  flex: 1;
  color: #94a3b8;
}
.comd__proveedor-accion {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border: 1px solid #bfd3f8;
  border-radius: 999px;
  background: #f5f8ff;
  color: #1e4fd6;
  font-size: 0.85rem;
  font-weight: 600;
}
.comd__error {
  margin: 4px 14px 0;
  font-size: 0.75rem;
  color: rgb(var(--v-theme-error));
}
.comd__medios :deep(.v-chip) {
  font-weight: 600;
}
.comd__acciones {
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 20px;
}
</style>
