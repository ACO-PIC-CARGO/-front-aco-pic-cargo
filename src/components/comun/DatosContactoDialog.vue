<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watch } from "vue";
import { useDisplay } from "vuetify";
import { avisoContacto, guardarDatosContacto } from "@/composables/useDatosContacto";
import { esShipper } from "@/components/folderEntities/Proveedor/tipoProveedor";
import { useAppStore } from "@/stores/app";
import type { Pais } from "@/types/catalogos";
import type { RolProveedor } from "@/types/entidades";
import { notifySuccess } from "@/utils/request";
import { digitosPrefijo, separarTelefono } from "./telefonoPais";

// Aviso único (ver useDatosContacto): al cliente le pide los datos de contacto y al proveedor su tipo.
// Obligatorio: lo mismo que en Nuevo Cliente / Nuevo Proveedor.
const PERU = "PE";
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const appStore = useAppStore();
const { smAndDown } = useDisplay();
const form = useTemplateRef<{ validate: () => Promise<{ valid: boolean }> }>("form");
const contacto = ref("");
const correo = ref("");
const numero = ref("");
const idPais = ref<number | null>(null);
const idTipo = ref<number | null>(null);
const producto = ref("");
const guardando = shallowRef(false);
const cargando = shallowRef(false);
const error = shallowRef("");

const ficha = computed(() => avisoContacto.ficha);
const esProveedor = computed(() => avisoContacto.tipo === "proveedor");
const paises = computed(() => (appStore.itemsPais as Pais[]).filter((pais) => digitosPrefijo(pais.phoneprefix)));
const paisElegido = computed(() => paises.value.find((pais) => pais.id === idPais.value));
const roles = computed(() => appStore.itemsDataRoleList as RolProveedor[]);
// "TR - Transportista" → "Transportista"
const nombreTipo = (rol: RolProveedor) => rol.name.replace(/^\S+\s+-\s+/, "");
const pideProducto = computed(() => esProveedor.value && !ficha.value?.producto && esShipper(roles.value, idTipo.value));
const titulo = computed(() => (esProveedor.value ? "Selecciona el tipo de proveedor" : "Agregar datos de contacto"));

const requerido = (texto: string) => (v: unknown) => !!String(v ?? "").trim() || texto;
const reglaCorreo = (v: unknown) => !v || CORREO.test(String(v).trim()) || "El correo no está bien escrito. Ejemplo: nombre@empresa.com";
const reglaNumero = (v: unknown) => /^[\d\s-]{6,20}$/.test(String(v ?? "").trim()) || "Escribe solo números, de 6 a 15 dígitos.";
const bandera = (pais?: Pais) => (pais?.codigo_iso ? `https://flagcdn.com/w40/${pais.codigo_iso.toLowerCase()}.png` : "");
const codigo = (pais?: Pais) => (pais ? `+${digitosPrefijo(pais.phoneprefix)}` : "");
const buscarPais = (_valor: string, texto: string, item?: { raw: Pais }) =>
  `${item?.raw.name} ${codigo(item?.raw)}`.toLowerCase().includes(texto.toLowerCase());

watch(
  () => avisoContacto.abierto,
  async (abierto) => {
    if (!abierto || !ficha.value) return;
    const actual = ficha.value;
    error.value = "";
    contacto.value = actual.contacto ?? "";
    correo.value = actual.correo ?? "";
    idTipo.value = actual.id_tipoproveedor;
    producto.value = actual.producto ?? "";
    numero.value = "";
    idPais.value = null;
    cargando.value = true;
    await Promise.all([
      esProveedor.value || paises.value.length ? null : appStore._getPais(),
      !esProveedor.value || roles.value.length ? null : appStore._getRole(),
    ]);
    cargando.value = false;
    if (esProveedor.value) return;
    const porDefecto = paises.value.find((pais) => pais.id === actual.id_pais) ?? paises.value.find((pais) => pais.codigo_iso === PERU);
    const telefono = separarTelefono(actual.telefono ?? "", paises.value, porDefecto);
    idPais.value = (telefono.pais ?? porDefecto)?.id ?? null;
    numero.value = telefono.local;
  },
  { immediate: true },
);

async function guardar() {
  if (!ficha.value || guardando.value || cargando.value) return;
  if (!(await form.value?.validate())?.valid) return;
  guardando.value = true;
  error.value = "";
  const { id } = ficha.value;
  const respuesta = await guardarDatosContacto(
    esProveedor.value
      ? { id, tipo: "proveedor", id_tipoproveedor: idTipo.value, producto: producto.value.trim() }
      : {
          id,
          tipo: "cliente",
          contacto: contacto.value.trim(),
          correo: correo.value.trim(),
          telefono: `${codigo(paisElegido.value)} ${numero.value.replace(/[\s-]/g, "")}`.trim(),
        },
  );
  guardando.value = false;
  if (!respuesta.estadoflag) {
    error.value = respuesta.mensaje || "No pudimos guardar los datos. Intenta de nuevo.";
    return;
  }
  void notifySuccess(esProveedor.value ? "Tipo de proveedor guardado." : "Datos de contacto guardados.");
  avisoContacto.cerrar(true);
}
</script>

<template>
  <v-dialog
    :model-value="avisoContacto.abierto"
    max-width="620"
    persistent
    scrollable
    :fullscreen="smAndDown"
  >
    <v-card
      v-if="ficha"
      rounded="lg"
    >
      <div class="dc-head">
        <span class="dc-head__icono"><v-icon
          :icon="esProveedor ? 'mdi-office-building-outline' : 'mdi-card-account-details-outline'"
          size="30"
        /></span>
        <div class="dc-head__texto">
          <h2 class="dc-head__titulo">
            {{ titulo }}
          </h2>
          <p class="dc-head__nombre">
            {{ esProveedor ? "Proveedor" : "Cliente" }}: <b>{{ ficha.nombre }}</b>
          </p>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="avisoContacto.cerrar(false)"
        />
      </div>
      <v-divider />
      <v-progress-linear
        v-if="cargando"
        indeterminate
        color="primary"
      />
      <v-card-text :class="{ 'dc-cuerpo--tipo': esProveedor }">
        <v-form
          ref="form"
          @submit.prevent="guardar"
        >
          <template v-if="esProveedor">
            <div class="dc-info">
              <v-icon
                icon="mdi-information-outline"
                size="26"
              />
              <p>
                Este proveedor aún no está <b>CLASIFICADO</b>. Una vez que selecciones el tipo de proveedor y guardes los cambios,
                <span class="dc-info__clave">este aviso no volverá a aparecer.</span>
              </p>
            </div>
            <v-autocomplete
              v-model="idTipo"
              :items="roles"
              :item-title="nombreTipo"
              item-value="id"
              placeholder="Selecciona una opción"
              aria-label="Tipo de proveedor"
              variant="outlined"
              density="comfortable"
              color="primary"
              :loading="cargando"
              :menu-props="{ maxHeight: 250 }"
              :list-props="{ density: 'compact' }"
              :rules="[requerido('Selecciona el tipo de proveedor.')]"
              no-data-text="No encontramos ese tipo de proveedor."
            />
          </template>
          <template v-if="pideProducto">
            <label
              class="dc-label"
              for="dc-producto"
            >Productos que vende <span class="text-error">*</span></label>
            <v-text-field
              id="dc-producto"
              v-model="producto"
              placeholder="Ejemplo: máquinas de costura"
              prepend-inner-icon="mdi-cube-outline"
              variant="outlined"
              density="comfortable"
              maxlength="255"
              :rules="[requerido('Indica los productos que vende.')]"
            />
          </template>
          <template v-if="!esProveedor">
            <label
              class="dc-label"
              for="dc-contacto"
            >Persona de contacto <span class="text-error">*</span></label>
            <v-text-field
              id="dc-contacto"
              v-model="contacto"
              placeholder="Nombre y apellido"
              prepend-inner-icon="mdi-account-outline"
              variant="outlined"
              density="comfortable"
              maxlength="255"
              :readonly="!!ficha.contacto"
              :rules="[requerido('Escribe el nombre de la persona de contacto.')]"
            />
            <label
              class="dc-label"
              for="dc-correo"
            >Correo electrónico <span class="dc-opcional">(opcional)</span></label>
            <v-text-field
              id="dc-correo"
              v-model="correo"
              type="email"
              placeholder="nombre@empresa.com"
              prepend-inner-icon="mdi-email-outline"
              variant="outlined"
              density="comfortable"
              maxlength="254"
              :rules="[reglaCorreo]"
            />
            <label
              class="dc-label"
              for="dc-telefono"
            >Teléfono <span class="text-error">*</span></label>
            <div class="dc-telefono">
              <v-autocomplete
                v-model="idPais"
                class="dc-telefono__pais"
                :items="paises"
                :item-title="codigo"
                item-value="id"
                :custom-filter="buscarPais"
                aria-label="Código del país"
                variant="outlined"
                density="comfortable"
                :loading="cargando"
                :menu-props="{ minWidth: 280 }"
                :rules="[requerido('Elige el país.')]"
                no-data-text="No encontramos ese país."
              >
                <template
                  v-if="bandera(paisElegido)"
                  #prepend-inner
                >
                  <img
                    :src="bandera(paisElegido)"
                    alt=""
                    class="dc-bandera"
                  >
                </template>
                <template #item="{ props: opcion, item }">
                  <v-list-item
                    v-bind="opcion"
                    :title="`${(item as unknown as Pais).name} (${codigo(item as unknown as Pais)})`"
                  />
                </template>
              </v-autocomplete>
              <v-text-field
                id="dc-telefono"
                v-model="numero"
                class="dc-telefono__numero"
                placeholder="987 654 321"
                inputmode="tel"
                variant="outlined"
                density="comfortable"
                :rules="[reglaNumero]"
              />
            </div>
          </template>
          <v-alert
            v-if="error"
            type="warning"
            variant="tonal"
            density="compact"
            :text="error"
          />
          <button
            type="submit"
            hidden
          />
        </v-form>
      </v-card-text>
      <v-divider />
      <v-card-actions class="pa-4">
        <v-spacer />
        <v-btn
          variant="outlined"
          class="text-none"
          :disabled="guardando"
          @click="avisoContacto.cerrar(false)"
        >
          Omitir por ahora
        </v-btn>
        <v-btn
          color="#0b57f0"
          variant="flat"
          class="text-none"
          append-icon="mdi-check"
          :loading="guardando"
          :disabled="cargando"
          @click="guardar"
        >
          Guardar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.dc-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
}
.dc-head__icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 52px;
  height: 52px;
  border-radius: 10px;
  color: #1a5fd0;
  background: #d6ebff;
}
.dc-head__texto {
  flex: 1 1 auto;
  min-width: 0;
}
.dc-head__titulo {
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 1.25;
  color: #0a1f44;
}
.dc-head__nombre {
  margin: 2px 0 0;
  color: #52617a;
  overflow-wrap: anywhere;
}
/* espacio para que la lista se abra debajo del campo, sin tapar el aviso */
.dc-cuerpo--tipo {
  min-height: 440px;
}
.dc-info {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
  padding: 14px 16px;
  border-radius: 10px;
  color: #1a4fd0;
  background: #d6ebff;
}
.dc-info p {
  margin: 0;
  color: #0a1f44;
}
.dc-info b,
.dc-info__clave {
  color: #1a4fd0;
}
.dc-label {
  display: block;
  margin-bottom: 6px;
  font-weight: 600;
  color: #0a1f44;
}
.dc-opcional {
  font-weight: 400;
  color: #6b7a93;
}
.dc-telefono {
  display: flex;
  gap: 8px;
}
.dc-telefono__pais {
  flex: 0 0 150px;
}
.dc-telefono__numero {
  flex: 1 1 auto;
  min-width: 0;
}
.dc-bandera {
  width: 24px;
  height: 16px;
  object-fit: cover;
  border-radius: 2px;
}
</style>
