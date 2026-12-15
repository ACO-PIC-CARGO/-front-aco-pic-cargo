<script setup lang="ts">
import { ref, watch } from "vue";
import moment from "moment";
import Swal from "sweetalert2";
import { useDisplay } from "vuetify";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { CONNECTION_ERROR_MESSAGE, notifySuccess, request } from "@/utils/request";

// Menú de la cuenta > Mi perfil: el usuario edita sus datos y cambia su clave.
// Usuario, roles y sucursales los asigna el administrador: aquí solo se muestran.
interface Perfil {
  usuario: string;
  names: string | null;
  surname: string | null;
  second_surname: string | null;
  nombrecompleto: string | null;
  phone: string | null;
  birthday: string | null;
  address: string | null;
  email_corporativo: string | null;
  roles: string | null;
  sucursales: string | null;
  ultimologin: string | null;
}
interface FormPerfil {
  names: string;
  surname: string;
  second_surname: string;
  phone: string;
  birthday: string | null;
  address: string;
  email_corporativo: string;
}

const abierto = defineModel<boolean>({ default: false });
const emit = defineEmits<{ actualizado: [nombrecompleto: string] }>();
const { xs } = useDisplay();

const URL = `${import.meta.env.VITE_URL_MAIN}mi_perfil`;
const HOY = moment().format("YYYY-MM-DD");
const pestana = ref<"datos" | "clave">("datos");
const cargando = ref(false);
const guardando = ref(false);
const error = ref("");
const perfil = ref<Perfil | null>(null);
const form = ref<FormPerfil>({ names: "", surname: "", second_surname: "", phone: "", birthday: null, address: "", email_corporativo: "" });
const frmDatos = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);
const frmClave = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);
const clave = ref({ actual: "", nueva: "", confirmar: "" });
const ver = ref({ actual: false, nueva: false });

const requerido = (campo: string) => (v: string) => !!v?.trim() || `Escribe tu ${campo}.`;
const telefonoValido = (v: string) => !v || /^[\d\s+()-]{6,20}$/.test(v) || "Escribe un teléfono válido (solo números).";
const correoValido = (v: string) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || "Escribe un correo válido.";
const claveLarga = (v: string) => (v?.length ?? 0) >= 8 || "Usa al menos 8 caracteres.";
const claveIgual = (v: string) => v === clave.value.nueva || "Las claves no coinciden.";

async function cargar() {
  cargando.value = true;
  error.value = "";
  const res = await request<Perfil>({ method: "get", url: URL });
  cargando.value = false;
  const datos = res.data?.[0];
  if (!res.estadoflag || !datos) {
    error.value = res.mensaje || CONNECTION_ERROR_MESSAGE;
    return;
  }
  perfil.value = datos;
  form.value = {
    names: datos.names?.trim() ?? "",
    surname: datos.surname?.trim() ?? "",
    second_surname: datos.second_surname?.trim() ?? "",
    phone: datos.phone ?? "",
    birthday: datos.birthday || null,
    address: datos.address ?? "",
    email_corporativo: datos.email_corporativo ?? "",
  };
}

async function guardarDatos() {
  if (!(await frmDatos.value?.validate())?.valid) return;
  guardando.value = true;
  const res = await request<{ nombrecompleto: string }>({ method: "put", url: URL, data: form.value });
  guardando.value = false;
  if (!res.estadoflag) {
    void Swal.fire({ icon: "warning", text: res.mensaje || CONNECTION_ERROR_MESSAGE });
    return;
  }
  const nombre = res.data?.[0]?.nombrecompleto;
  if (nombre) emit("actualizado", nombre);
  notifySuccess(res.mensaje || "Guardamos tus datos.");
  abierto.value = false;
}

async function cambiarClave() {
  if (!(await frmClave.value?.validate())?.valid) return;
  guardando.value = true;
  const res = await request({
    method: "put",
    url: `${URL}/clave`,
    data: { clave_actual: clave.value.actual, clave_nueva: clave.value.nueva },
  });
  guardando.value = false;
  if (!res.estadoflag) {
    void Swal.fire({ icon: "warning", text: res.mensaje || CONNECTION_ERROR_MESSAGE });
    return;
  }
  void Swal.fire({ icon: "success", text: res.mensaje || "Cambiamos tu clave." });
  abierto.value = false;
}

watch(abierto, (valor) => {
  if (!valor) return;
  pestana.value = "datos";
  clave.value = { actual: "", nueva: "", confirmar: "" };
  ver.value = { actual: false, nueva: false };
  void cargar();
}, { immediate: true });
</script>

<template>
  <v-dialog
    v-model="abierto"
    max-width="720"
    :fullscreen="xs"
    scrollable
  >
    <v-card class="perfil">
      <!-- cabecera azul -->
      <div class="perfil__head">
        <span
          class="perfil__avatar"
          aria-hidden="true"
        >
          <v-icon size="64">mdi-account</v-icon>
          <span class="perfil__avatar-badge"><v-icon size="18">mdi-pencil</v-icon></span>
        </span>
        <span
          class="perfil__head-sep"
          aria-hidden="true"
        />
        <div class="perfil__head-text">
          <h2>Mi perfil</h2>
          <p>{{ perfil?.nombrecompleto || "Tus datos de usuario" }}</p>
        </div>
        <v-btn
          class="perfil__cerrar"
          icon="mdi-close"
          variant="text"
          aria-label="Cerrar"
          @click="abierto = false"
        />
      </div>

      <!-- pestañas sobre la cabecera -->
      <div class="perfil__tabs">
        <v-tabs
          v-model="pestana"
          grow
          hide-slider
        >
          <v-tab
            value="datos"
            class="perfil__tab"
            prepend-icon="mdi-card-account-details"
          >
            Mis datos
          </v-tab>
          <v-tab
            value="clave"
            class="perfil__tab"
            prepend-icon="mdi-lock"
          >
            Cambiar clave
          </v-tab>
        </v-tabs>
      </div>

      <v-card-text class="perfil__body">
        <template v-if="cargando">
          <v-progress-linear
            indeterminate
            color="primary"
            class="mb-3"
          />
          <p class="perfil__aviso">
            Cargando tus datos…
          </p>
        </template>
        <v-alert
          v-else-if="error"
          type="warning"
          variant="tonal"
          :text="error"
        >
          <template #append>
            <v-btn
              variant="text"
              @click="cargar"
            >
              Reintentar
            </v-btn>
          </template>
        </v-alert>

        <v-window
          v-else-if="perfil"
          v-model="pestana"
        >
          <v-window-item value="datos">
            <v-form
              id="frm-mi-perfil"
              ref="frmDatos"
              @submit.prevent="guardarDatos"
            >
              <div class="perfil__grid">
                <div class="campo campo--full">
                  <span class="campo__tile"><v-icon>mdi-account-edit</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-1"
                    >Nombres *</label>
                    <v-text-field
                      id="mp-campo-1"
                      v-model="form.names"
                      variant="plain"
                      hide-details="auto"
                      :rules="[requerido('nombre')]"
                      maxlength="100"
                    />
                  </span>
                </div>
                <div class="campo">
                  <span class="campo__tile"><v-icon>mdi-account-edit</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-2"
                    >Apellido paterno *</label>
                    <v-text-field
                      id="mp-campo-2"
                      v-model="form.surname"
                      variant="plain"
                      hide-details="auto"
                      :rules="[requerido('apellido paterno')]"
                      maxlength="100"
                    />
                  </span>
                </div>
                <div class="campo">
                  <span class="campo__tile"><v-icon>mdi-account</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-3"
                    >Apellido materno</label>
                    <v-text-field
                      id="mp-campo-3"
                      v-model="form.second_surname"
                      variant="plain"
                      hide-details="auto"
                      maxlength="100"
                    />
                  </span>
                </div>
                <div class="campo">
                  <span class="campo__tile"><v-icon>mdi-phone</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-4"
                    >Teléfono</label>
                    <v-text-field
                      id="mp-campo-4"
                      v-model="form.phone"
                      variant="plain"
                      inputmode="tel"
                      hide-details="auto"
                      :rules="[telefonoValido]"
                      maxlength="20"
                    />
                  </span>
                </div>
                <div class="campo campo--fecha">
                  <span class="campo__tile"><v-icon>mdi-calendar-month</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-fecha"
                    >Fecha de nacimiento</label>
                    <FormatFecha
                      id="mp-campo-fecha"
                      v-model="form.birthday"
                      label=""
                      field-class="campo__fecha"
                      hide-details="auto"
                      clearable
                      :max="HOY"
                    />
                  </span>
                </div>
                <div class="campo-grupo campo--full">
                  <div class="campo">
                    <span class="campo__tile"><v-icon>mdi-email</v-icon></span>
                    <span class="campo__cuerpo">
                      <label
                        class="campo__label"
                        for="mp-campo-5"
                      >Correo corporativo</label>
                      <v-text-field
                        id="mp-campo-5"
                        v-model="form.email_corporativo"
                        variant="plain"
                        hide-details="auto"
                        :rules="[correoValido]"
                        maxlength="150"
                      />
                    </span>
                  </div>
                  <p class="campo__nota">
                    Lo usamos para enviarte avisos y correos del sistema.
                  </p>
                </div>
                <div class="campo campo--full">
                  <span class="campo__tile"><v-icon>mdi-map-marker</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-6"
                    >Dirección</label>
                    <v-text-field
                      id="mp-campo-6"
                      v-model="form.address"
                      variant="plain"
                      hide-details="auto"
                      maxlength="250"
                    />
                  </span>
                </div>
              </div>

              <div class="perfil__admin">
                <v-icon
                  class="perfil__admin-icon"
                  size="40"
                >
                  mdi-shield-check
                </v-icon>
                <span
                  class="perfil__admin-sep"
                  aria-hidden="true"
                />
                <div>
                  <dl class="perfil__admin-datos">
                    <dt>Usuario:</dt>
                    <dd>{{ perfil.usuario }}</dd>
                    <dt>Roles:</dt>
                    <dd>{{ perfil.roles || "—" }}</dd>
                    <dt>Sucursales:</dt>
                    <dd>{{ perfil.sucursales || "—" }}</dd>
                  </dl>
                  <p class="perfil__admin-nota">
                    El usuario, los roles y las sucursales los cambia el administrador.
                  </p>
                </div>
              </div>
            </v-form>
          </v-window-item>

          <v-window-item value="clave">
            <v-form
              id="frm-mi-clave"
              ref="frmClave"
              @submit.prevent="cambiarClave"
            >
              <div class="perfil__grid perfil__grid--una">
                <div class="campo">
                  <span class="campo__tile"><v-icon>mdi-lock</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-7"
                    >Clave actual *</label>
                    <v-text-field
                      id="mp-campo-7"
                      v-model="clave.actual"
                      variant="plain"
                      autocomplete="current-password"
                      hide-details="auto"
                      :type="ver.actual ? 'text' : 'password'"
                      :append-inner-icon="ver.actual ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
                      :rules="[requerido('clave actual')]"
                      @click:append-inner="ver.actual = !ver.actual"
                    />
                  </span>
                </div>
                <div class="campo-grupo">
                  <div class="campo">
                    <span class="campo__tile"><v-icon>mdi-lock-reset</v-icon></span>
                    <span class="campo__cuerpo">
                      <label
                        class="campo__label"
                        for="mp-campo-8"
                      >Clave nueva *</label>
                      <v-text-field
                        id="mp-campo-8"
                        v-model="clave.nueva"
                        variant="plain"
                        autocomplete="new-password"
                        hide-details="auto"
                        :type="ver.nueva ? 'text' : 'password'"
                        :append-inner-icon="ver.nueva ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
                        :rules="[claveLarga]"
                        @click:append-inner="ver.nueva = !ver.nueva"
                      />
                    </span>
                  </div>
                  <p class="campo__nota">
                    Al menos 8 caracteres.
                  </p>
                </div>
                <div class="campo">
                  <span class="campo__tile"><v-icon>mdi-lock-check</v-icon></span>
                  <span class="campo__cuerpo">
                    <label
                      class="campo__label"
                      for="mp-campo-9"
                    >Repite la clave nueva *</label>
                    <v-text-field
                      id="mp-campo-9"
                      v-model="clave.confirmar"
                      variant="plain"
                      autocomplete="new-password"
                      hide-details="auto"
                      :type="ver.nueva ? 'text' : 'password'"
                      :rules="[claveIgual]"
                    />
                  </span>
                </div>
              </div>
              <div class="perfil__admin perfil__admin--info">
                <v-icon
                  class="perfil__admin-icon"
                  size="40"
                >
                  mdi-shield-lock
                </v-icon>
                <span
                  class="perfil__admin-sep"
                  aria-hidden="true"
                />
                <p class="perfil__admin-texto">
                  Al cambiar tu clave cerramos tu sesión en los demás dispositivos. Este seguirá conectado.
                </p>
              </div>
            </v-form>
          </v-window-item>
        </v-window>
      </v-card-text>

      <div
        v-if="perfil && !cargando && !error"
        class="perfil__acciones"
      >
        <v-btn
          class="perfil__btn perfil__btn--cancelar"
          variant="outlined"
          prepend-icon="mdi-restore"
          @click="abierto = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          class="perfil__btn perfil__btn--guardar"
          type="submit"
          variant="flat"
          :form="pestana === 'datos' ? 'frm-mi-perfil' : 'frm-mi-clave'"
          :prepend-icon="pestana === 'datos' ? 'mdi-content-save' : 'mdi-lock-check'"
          :loading="guardando"
        >
          {{ pestana === "datos" ? "Guardar cambios" : "Cambiar clave" }}
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.perfil.v-card {
  border-radius: 24px !important;
  overflow: hidden;
  color: #0a1f44;
  background: #fff;
}

/* cabecera */
.perfil__head {
  position: relative;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 22px;
  padding: 26px 22px 54px 40px;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(135deg, #0a3a9c 0%, #0b4fbf 55%, #1f74e0 100%);
}
.perfil__head::after {
  content: "";
  position: absolute;
  right: -80px;
  bottom: -120px;
  width: 420px;
  height: 240px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  pointer-events: none;
}
.perfil__avatar {
  position: relative;
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 108px;
  height: 108px;
  border-radius: 50%;
  background: #eaf2ff;
  color: #0b4fbf;
}
.perfil__avatar-badge {
  position: absolute;
  right: -2px;
  bottom: 2px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 3px solid #eaf2ff;
  border-radius: 50%;
  background: #fff;
  color: #0b4fbf;
}
.perfil__head-sep {
  align-self: stretch;
  width: 1px;
  margin: 8px 0;
  background: rgba(255, 255, 255, 0.45);
}
.perfil__head-text {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-width: 0;
}
.perfil__head-text h2 {
  margin: 0;
  font-size: 2rem;
  font-weight: 800;
  line-height: 1.1;
}
.perfil__head-text p {
  margin: 6px 0 0;
  font-size: 1.15rem;
  font-weight: 500;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
.perfil__cerrar {
  position: absolute !important;
  top: 12px;
  right: 12px;
  z-index: 2;
  color: #fff !important;
}

/* pestañas: panel blanco que monta sobre la cabecera */
.perfil__tabs {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  margin-top: -30px;
  padding: 14px 18px 0;
  border-radius: 24px 24px 0 0;
  background: #f3f6fb;
}
.perfil__tab.v-tab {
  min-height: 60px;
  border-radius: 16px 16px 0 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
  color: #4a5872;
}
.perfil__tab.v-tab--selected {
  background: #e7f0ff;
  color: #0b5ed7;
  box-shadow: inset 0 -4px 0 #0b5ed7;
}

/* cuerpo */
.perfil__body {
  padding: 18px 18px 8px !important;
}
.perfil__aviso {
  text-align: center;
  color: #3b4a63;
}
.perfil__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
}
.perfil__grid--una {
  grid-template-columns: minmax(0, 1fr);
}
.campo--full {
  grid-column: 1 / -1;
}
.campo {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 72px;
  padding: 8px 14px 8px 12px;
  border: 1px solid #dbe4f1;
  border-radius: 16px;
  background: #fff;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.campo:focus-within {
  border-color: #0b5ed7;
  box-shadow: 0 0 0 3px rgba(11, 94, 215, 0.12);
}
.campo__tile {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: #eaf2ff;
  color: #0b5ed7;
}
.campo :deep(.v-input) {
  flex: 1 1 auto;
  min-width: 0;
}
.campo :deep(.v-field) {
  background: transparent !important;
  box-shadow: none !important;
}
.campo :deep(.v-field__outline),
.campo :deep(.v-field__overlay) {
  display: none;
}
.campo__cuerpo {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}
.campo__label {
  font-size: 0.85rem;
  color: #4a5872;
  cursor: pointer;
}
.campo :deep(.v-field__input) {
  min-height: 32px;
  padding-top: 2px;
  padding-bottom: 2px;
  font-size: 1.1rem;
  color: #0a1f44;
}
.campo :deep(.v-field) {
  --v-field-padding-start: 0;
  padding-inline-start: 0;
}
/* fecha (FormatFecha): un solo ícono, el del círculo de la izquierda; el campo abre el calendario al hacer clic */
.campo--fecha :deep(.v-input__prepend) {
  display: none;
}
.campo--fecha :deep(.v-field__input) {
  cursor: pointer;
}
.campo-grupo {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.campo__nota {
  margin: 0 0 0 78px;
  font-size: 0.85rem;
  font-style: italic;
  color: #4a5872;
}

/* datos que cambia el administrador */
.perfil__admin {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 16px;
  padding: 14px 18px;
  border: 1px solid #d6e3f6;
  border-radius: 16px;
  background: #eef4fd;
}
.perfil__admin-icon {
  flex: 0 0 auto;
  color: #0b5ed7;
}
.perfil__admin-sep {
  align-self: stretch;
  width: 1px;
  background: #b9c9e3;
}
.perfil__admin-datos {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 18px;
  margin: 0;
  font-size: 0.95rem;
}
.perfil__admin-datos dt {
  color: #3b4a63;
}
.perfil__admin-datos dd {
  margin: 0;
  font-weight: 700;
  color: #0a1f44;
}
.perfil__admin-nota {
  grid-column: 1 / -1;
  margin: 4px 0 0;
  font-size: 0.85rem;
  font-style: italic;
  color: #4a5872;
}
.perfil__admin-texto {
  margin: 0;
  font-size: 0.95rem;
  color: #0a1f44;
}

/* acciones */
.perfil__acciones {
  display: flex;
  flex: 0 0 auto;
  justify-content: flex-end;
  gap: 14px;
  padding: 14px 18px 18px;
  border-top: 1px solid #e6edf7;
}
.perfil__btn.v-btn {
  height: 50px;
  padding: 0 24px;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.perfil__btn--cancelar.v-btn {
  border-color: #c9d4e5;
  color: #0a1f44;
}
.perfil__btn--guardar.v-btn {
  background: #0b5ed7;
  color: #fff;
}

/* celular */
@media (max-width: 599px) {
  .perfil__head {
    gap: 14px;
    padding: 20px 52px 46px 18px;
  }
  .perfil__avatar {
    width: 72px;
    height: 72px;
  }
  .perfil__avatar :deep(.v-icon) {
    font-size: 44px;
  }
  .perfil__head-text h2 {
    font-size: 1.5rem;
  }
  .perfil__head-text p {
    font-size: 0.95rem;
  }
  .perfil__grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .campo__nota {
    margin-left: 12px;
  }
  .perfil__admin {
    align-items: flex-start;
  }
  .perfil__admin-datos {
    grid-template-columns: 1fr;
    gap: 0;
  }
  .perfil__admin-datos dd {
    margin-bottom: 6px;
  }
  .perfil__acciones .v-btn {
    flex: 1 1 0;
    padding: 0 12px;
  }
}
</style>
