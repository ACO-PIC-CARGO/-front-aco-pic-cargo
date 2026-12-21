<script setup lang="ts">
// Editar y Ver usuario en una sola pantalla (sin pestañas): cabecera con el usuario, Información Personal,
// Acceso al Sistema, Roles y Permisos. Con "soloVer" todo queda en lectura y el pie lleva a Editar.
import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useRolesStore } from "@/stores/roles";
import { useSecuritysStore } from "@/stores/securitys";
import { useUserStore } from "@/stores/user";
import { usePermissions } from "@/composables/usePermissions";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import type { RoleOption } from "@/types/roles";
import type { UsuarioPosicion, UsuarioSucursal } from "@/types/seguridad";
import type { SucursalSesion } from "@/types/sesion";
import { matchesPassword, passwordRules } from "./passwordRules";

const props = withDefaults(defineProps<{ soloVer?: boolean }>(), { soloVer: false });

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();
const rolesStore = useRolesStore();
const securitysStore = useSecuritysStore();
const { can } = usePermissions();

// campos con borde, compactos y con el mensaje de error solo cuando hay error
const CAMPO = { variant: "outlined", density: "compact", color: "teal", hideDetails: "auto" } as const;
// ícono según el nombre del rol (genérico si no coincide)
const ICONOS_ROL: [RegExp, string][] = [
  [/ADMIN/i, "mdi-shield-account"],
  [/OPERA/i, "mdi-cog"],
  [/PRICING/i, "mdi-tag"],
  [/TRAFIC|TRÁFIC/i, "mdi-car"],
  [/MASTER|SISTEMA/i, "mdi-account-group"],
  [/VEND|VENTA|COMERCIAL/i, "mdi-cart"],
];
const iconoRol = (nombre: string) => ICONOS_ROL.find(([re]) => re.test(nombre))?.[1] ?? "mdi-badge-account-outline";
const ROLES_VISIBLES = 6;

const headersSucursal = [
  { title: "Documento", key: "document" },
  { title: "Nombre", key: "trade_name" },
  { title: "Acción", key: "action", sortable: false },
] as const;
const itemPositon = ref<RoleOption | "">("");
const errPosition = ref("");
const itemSucursal = ref<SucursalSesion | "">("");
const errSucursal = ref("");
const loadingEstado = ref(false);
const loadingCity = ref(false);
const loadingDistrito = ref(false);
const mostrarflag = ref(false);
const espassword = ref(true);
const guardando = ref(false);
const verTodosRoles = ref(false);
const pedirSucursal = ref(false);
const frmUsuario = useTemplateRef("frmUsuario");
const requerido = (v: unknown) => !!String(v ?? "").trim() || "Dato Requerido";
const correoValido = (v: unknown) =>
  !String(v ?? "").trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v).trim()) || "Escribe un correo válido (ej. nombre@empresa.com)";
let savedRoleIds = new Set<number | undefined>();
let savedBranchIds = new Set<number | undefined>();

// cabecera
const nombreCompleto = computed(() =>
  [userStore.model.names, userStore.model.surname, userStore.model.second_surname].filter(Boolean).join(" ") || "Usuario",
);
const iniciales = computed(() =>
  [userStore.model.names, userStore.model.surname]
    .map((parte) => String(parte ?? "").trim().charAt(0))
    .join("")
    .toUpperCase() || "U",
);
const activo = computed(() => Number(userStore.model.status) === 1);
const rolesActivos = computed(() => userStore.positions.filter((v) => !!v.status));
const rolesMostrados = computed(() => (verTodosRoles.value ? rolesActivos.value : rolesActivos.value.slice(0, ROLES_VISIBLES)));
const subtitulo = computed(() => rolesActivos.value.map((rol) => rol.name).join(" · ") || "Usuario del sistema");
const sucursalesActivas = computed(() => userStore.sucursales.filter((v) => !!v.status));
// la sucursal solo se pide si el usuario no tiene ninguna (las demás se gestionan en Seguridad)
const verSucursales = computed(() => !props.soloVer && (pedirSucursal.value || sucursalesActivas.value.length === 0));

onMounted(async () => {
  userStore.model.id = route.params.id as string;
  appStore.spiner = true;
  await userStore.GetVerUsers();
  savedRoleIds = new Set(userStore.positions.map((role) => role.id_position));
  savedBranchIds = new Set(userStore.sucursales.map((sucursal) => sucursal.id_branch));
  await appStore._getDocumentsPais();
  await appStore._getPais();
  await appStore._getSex();
  if (!props.soloVer) {
    await rolesStore.fetchRoleOptions();
    await securitysStore.CargarBranch();
  }
  await appStore._getState(userStore.model.id_pais);
  await appStore._getCity(userStore.model.id_state);
  await appStore._getTown(userStore.model.id_city);
  appStore.spiner = false;
  mostrarflag.value = true;
});

// agregar rol / sucursal: se revisa aquí (no con rules, para que su campo vacío no frene el Guardar)
function agregarSucursal() {
  errSucursal.value = "";
  if (!itemSucursal.value) {
    errSucursal.value = "Elige una sucursal";
    return;
  }
  const selected = itemSucursal.value as SucursalSesion;
  if (userStore.sucursales.some((v) => v.id_branch == selected.id)) {
    const inactiva = userStore.sucursales.find((v) => v.id_branch == selected.id && !v.status);
    if (inactiva) inactiva.status = true;
    else errSucursal.value = "La sucursal ya se encuentra asignada.";
  } else {
    userStore.sucursales.push({ ...selected, id_branch: selected.id, status: true });
  }
  itemSucursal.value = "";
}
function agregarPosicion() {
  errPosition.value = "";
  if (!itemPositon.value) {
    errPosition.value = "Elige un rol";
    return;
  }
  const selected = itemPositon.value as RoleOption;
  if (userStore.positions.some((v) => v.id_position == selected.id)) {
    const inactivo = userStore.positions.find((v) => v.id_position == selected.id && !v.status);
    if (inactivo) inactivo.status = true;
    else errPosition.value = "Este rol ya está asignado al usuario.";
  } else {
    userStore.positions.push({ ...selected, id_position: selected.id, status: true });
  }
  itemPositon.value = "";
}

async function ObtenerEstados(id_pais: number | string | undefined) {
  loadingEstado.value = true;
  await appStore._getState(id_pais);
  loadingEstado.value = false;
}
async function ObtenerCity(id_state: number | string | undefined) {
  loadingCity.value = true;
  await appStore._getCity(id_state);
  loadingCity.value = false;
}
async function ObtenerDistrito(id_city: number | string | undefined) {
  loadingDistrito.value = true;
  await appStore._getTown(id_city);
  loadingDistrito.value = false;
}

// The API saves a role or branch the user never had as active whatever status it gets, so an unsaved one is dropped.
function removeUnsavedOrSwitchOff<Row extends { status?: number | boolean }>(rows: Row[], row: Row, saved: boolean) {
  if (saved) row.status = false;
  else rows.splice(rows.indexOf(row), 1);
}
function eliminarPosition(position: UsuarioPosicion) {
  removeUnsavedOrSwitchOff(userStore.positions, position, savedRoleIds.has(position.id_position));
}
function eliminarbranch(sucursal: UsuarioSucursal) {
  removeUnsavedOrSwitchOff(userStore.sucursales, sucursal, savedBranchIds.has(sucursal.id_branch));
}

function cambiarClave(activar: boolean) {
  userStore.model.cambiarClave = activar;
  if (!activar) Object.assign(userStore.model, { clave: "", confirmclave: "" });
}

// lleva la vista al primer campo con error (ya no hay pestañas que abrir)
async function mostrarError(selector = ".v-input--error") {
  await nextTick();
  document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function guardarUsuario() {
  if (!(await frmUsuario.value!.validate()).valid) {
    await mostrarError();
    return false;
  }
  if (rolesActivos.value.length == 0) {
    errPosition.value = "Es necesario asignar al menos un rol al usuario.";
    await mostrarError("#us-roles");
    return false;
  }
  if (sucursalesActivas.value.length == 0) {
    pedirSucursal.value = true;
    errSucursal.value = "Es necesario asignar al menos una Sucursal, al usuario";
    await mostrarError("#us-sucursales");
    return false;
  }
  guardando.value = true;
  try {
    await userStore.ActualizarUsers();
  } finally {
    guardando.value = false;
  }
}

const volverAlListado = () => router.push({ name: "listUser" });
const irAEditar = () => router.push({ name: "editarUser", params: { id: route.params.id as string } });
</script>

<template>
  <div
    v-if="mostrarflag"
    class="us"
  >
    <!-- cabecera: quién es y en qué estado está -->
    <header class="us__cab">
      <div class="us__avatar">
        {{ iniciales }}
      </div>
      <div class="us__quien">
        <h2 class="us__nombre">
          {{ nombreCompleto }}
        </h2>
        <p class="us__rolestexto">
          {{ subtitulo }}
        </p>
      </div>
      <span class="us__sep" />
      <span
        class="us__estado"
        :class="activo ? 'us__estado--on' : 'us__estado--off'"
      >
        <v-icon size="22">{{ activo ? "mdi-check-circle" : "mdi-close-circle" }}</v-icon>
        {{ activo ? "Activo" : "Inactivo" }}
      </span>
      <v-spacer />
      <div
        v-if="userStore.model.fecha_creacion || userStore.model.fecha_actualizacion"
        class="us__fechas"
      >
        <span v-if="userStore.model.fecha_creacion">
          <v-icon size="18">mdi-calendar-month-outline</v-icon>
          Creado: {{ userStore.model.fecha_creacion }}
        </span>
        <span
          v-if="userStore.model.fecha_actualizacion"
          class="us__fechas-sep"
        >
          <v-icon size="18">mdi-history</v-icon>
          Últ. actualización: {{ userStore.model.fecha_actualizacion }}
        </span>
      </div>
    </header>

    <v-form
      ref="frmUsuario"
      :readonly="soloVer"
      @submit.prevent
    >
      <v-row class="us__cuerpo">
        <!-- Información personal (table_entities) -->
        <v-col
          cols="12"
          lg="6"
        >
          <section class="us__card">
            <header class="us__card-cab">
              <span class="us__card-icono"><v-icon size="22">mdi-account</v-icon></span>
              <div>
                <h3 class="us__card-titulo">
                  Información Personal
                </h3>
                <p class="us__card-sub">
                  Datos generales del usuario
                </p>
              </div>
            </header>
            <div class="us__grid">
              <div>
                <label class="us__label">Tipo de Documento (*)</label>
                <v-autocomplete
                  v-model="userStore.model.id_document"
                  :items="appStore.itemsDocumentsPais"
                  item-title="description"
                  item-value="id"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-file-document-outline"
                  placeholder="Seleccione el tipo"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">N° Documento (*)</label>
                <v-text-field
                  v-model="userStore.model.document"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-card-account-details-outline"
                  placeholder="Ingrese documento"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Nombres (*)</label>
                <v-text-field
                  v-model="userStore.model.names"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-account-outline"
                  placeholder="Ingrese nombres"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Apellido Paterno (*)</label>
                <v-text-field
                  v-model="userStore.model.surname"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-account-outline"
                  placeholder="Ingrese apellido paterno"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Apellido Materno</label>
                <v-text-field
                  v-model="userStore.model.second_surname"
                  prepend-inner-icon="mdi-account-outline"
                  placeholder="Ingrese apellido materno"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Teléfono (*)</label>
                <v-text-field
                  v-model="userStore.model.phone"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-phone-outline"
                  placeholder="Ingrese teléfono"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Correo personal</label>
                <v-text-field
                  v-model="userStore.model.email"
                  prepend-inner-icon="mdi-email-outline"
                  title="Es el correo con el que se creó el usuario; no se cambia aquí."
                  disabled
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Fecha Nacimiento</label>
                <FormatFecha
                  v-model="userStore.model.birthday"
                  label=""
                  placeholder="dd/mm/aaaa"
                  prepend-inner-icon="mdi-calendar-blank-outline"
                  hide-details="auto"
                  :outlined="true"
                  density="compact"
                  :clearable="!soloVer"
                  :verflag="soloVer"
                />
              </div>
              <div>
                <label class="us__label">Sexo (*)</label>
                <v-autocomplete
                  v-model="userStore.model.id_sex"
                  :items="appStore.itemsSex"
                  item-title="name"
                  item-value="id"
                  :rules="[requerido]"
                  :item-props="(item) => ({ disabled: item.status != 1 })"
                  prepend-inner-icon="mdi-gender-male-female"
                  placeholder="Seleccione"
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">País (*)</label>
                <!-- @vue-expect-error the Pais type does not declare status -->
                <v-autocomplete
                  v-model="userStore.model.id_pais"
                  :items="appStore.itemsPais"
                  item-title="name"
                  item-value="id"
                  :item-props="(item) => ({ disabled: item.status != 1 })"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-web"
                  placeholder="Seleccione el país"
                  v-bind="CAMPO"
                  @update:model-value="ObtenerEstados(userStore.model.id_pais)"
                />
              </div>
              <div v-if="userStore.model.id_pais">
                <label class="us__label">Estado (Región) (*)</label>
                <v-autocomplete
                  v-model="userStore.model.id_state"
                  :items="appStore.itemsState"
                  item-title="name"
                  item-value="id"
                  :loading="loadingEstado"
                  :item-props="(item) => ({ disabled: item.status != 1 })"
                  prepend-inner-icon="mdi-map-marker-outline"
                  placeholder="Estado"
                  v-bind="CAMPO"
                  @update:model-value="ObtenerCity(userStore.model.id_state)"
                />
              </div>
              <div v-if="userStore.model.id_state">
                <label class="us__label">Ciudad (*)</label>
                <v-autocomplete
                  v-model="userStore.model.id_city"
                  :items="appStore.itemsCity"
                  item-title="name"
                  item-value="id"
                  :loading="loadingCity"
                  :item-props="(item) => ({ disabled: item.status != 1 })"
                  prepend-inner-icon="mdi-city-variant-outline"
                  placeholder="Ciudad"
                  v-bind="CAMPO"
                  @update:model-value="ObtenerDistrito(userStore.model.id_city)"
                />
              </div>
              <div v-if="userStore.model.id_city">
                <label class="us__label">Distrito (*)</label>
                <v-autocomplete
                  v-model="userStore.model.id_town"
                  :items="appStore.itemsTown"
                  item-title="name"
                  item-value="id"
                  :loading="loadingDistrito"
                  :item-props="(item) => ({ disabled: item.status != 1 })"
                  prepend-inner-icon="mdi-map-marker-radius-outline"
                  placeholder="Distrito"
                  v-bind="CAMPO"
                />
              </div>
              <div class="us__ancho">
                <label class="us__label">Dirección (*)</label>
                <v-text-field
                  v-model="userStore.model.address"
                  :rules="[requerido]"
                  prepend-inner-icon="mdi-home-outline"
                  placeholder="Ingrese dirección"
                  v-bind="CAMPO"
                />
              </div>
            </div>
          </section>
        </v-col>

        <v-col
          cols="12"
          lg="6"
          class="us__derecha"
        >
          <!-- Acceso al sistema (table_users) -->
          <section class="us__card">
            <header class="us__card-cab">
              <span class="us__card-icono"><v-icon size="22">mdi-shield-outline</v-icon></span>
              <div>
                <h3 class="us__card-titulo">
                  Acceso al Sistema
                </h3>
                <p class="us__card-sub">
                  Credenciales y estado de la cuenta
                </p>
              </div>
            </header>
            <div class="us__grid">
              <div>
                <label class="us__label">Usuario (inicio de sesión)</label>
                <v-text-field
                  :model-value="userStore.model.users || userStore.model.email"
                  prepend-inner-icon="mdi-account-outline"
                  disabled
                  v-bind="CAMPO"
                />
              </div>
              <div>
                <label class="us__label">Correo corporativo</label>
                <v-text-field
                  v-model="userStore.model.email_corporativo"
                  type="email"
                  :rules="[correoValido]"
                  prepend-inner-icon="mdi-email-outline"
                  placeholder="nombre@empresa.com"
                  v-bind="CAMPO"
                />
                <p class="us__ayuda">
                  Va en copia oculta (CCO) del Aviso de llegada que envía este usuario.
                </p>
              </div>
              <div>
                <label class="us__label">Estado de la cuenta</label>
                <v-switch
                  v-model="userStore.model.status"
                  :true-value="1"
                  :false-value="0"
                  :label="activo ? 'Activo' : 'Inactivo'"
                  color="teal"
                  density="compact"
                  inset
                  hide-details
                />
              </div>
              <div v-if="!soloVer">
                <label class="us__label"><v-icon size="16">mdi-lock-outline</v-icon>Clave</label>
                <v-btn
                  v-if="!userStore.model.cambiarClave"
                  variant="outlined"
                  class="us__btn-clave"
                  prepend-icon="mdi-key-variant"
                  @click="cambiarClave(true)"
                >
                  Cambiar clave
                </v-btn>
                <v-btn
                  v-else
                  variant="text"
                  color="red"
                  prepend-icon="mdi-close"
                  @click="cambiarClave(false)"
                >
                  No cambiar la clave
                </v-btn>
              </div>
              <template v-if="userStore.model.cambiarClave && !soloVer">
                <div>
                  <label class="us__label">Nueva clave (*)</label>
                  <v-text-field
                    v-model="userStore.model.clave"
                    :type="espassword ? 'password' : 'text'"
                    :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                    :rules="passwordRules"
                    prepend-inner-icon="mdi-lock"
                    placeholder="Mínimo 8 caracteres"
                    v-bind="CAMPO"
                    @click:append-inner="espassword = !espassword"
                  />
                </div>
                <div>
                  <label class="us__label">Repite la nueva clave (*)</label>
                  <v-text-field
                    v-model="userStore.model.confirmclave"
                    :type="espassword ? 'password' : 'text'"
                    :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                    :rules="[matchesPassword(() => userStore.model.clave)]"
                    prepend-inner-icon="mdi-lock-check"
                    placeholder="Repite la clave"
                    v-bind="CAMPO"
                    @click:append-inner="espassword = !espassword"
                  />
                </div>
              </template>
            </div>
            <div class="us__nota">
              <v-icon size="20">
                mdi-information
              </v-icon>
              {{
                activo
                  ? "El usuario podrá acceder al sistema con el usuario y contraseña asignados."
                  : "La cuenta está inactiva: el usuario no podrá iniciar sesión."
              }}
            </div>
          </section>

          <!-- Roles y departamento -->
          <section
            id="us-roles"
            class="us__card"
          >
            <header class="us__card-cab">
              <span class="us__card-icono"><v-icon size="22">mdi-puzzle</v-icon></span>
              <div>
                <h3 class="us__card-titulo">
                  Roles y Permisos
                </h3>
                <p class="us__card-sub">
                  Asignación de roles y departamento
                </p>
              </div>
            </header>
            <div class="us__grid">
              <div>
                <label class="us__label">Departamento</label>
                <v-radio-group
                  v-model="userStore.model.departamento"
                  :rules="[(v) => !!v || 'Dato Requerido']"
                  inline
                  color="teal"
                  hide-details="auto"
                >
                  <v-radio
                    label="Pricing"
                    :value="1"
                  />
                  <v-radio
                    label="Operativo"
                    :value="2"
                  />
                </v-radio-group>
              </div>
            </div>
            <div
              v-if="!soloVer"
              class="us__agregar"
            >
              <!-- @vue-expect-error the value starts as an empty string -->
              <v-autocomplete
                v-model="itemPositon"
                :items="rolesStore.options"
                item-title="name"
                item-value="id"
                return-object
                label="Rol"
                placeholder="Busca un rol para agregarlo"
                :error-messages="errPosition"
                v-bind="CAMPO"
                prepend-inner-icon="mdi-badge-account-outline"
                @update:model-value="errPosition = ''"
              >
                <template #item="{ props: itemProps, item }">
                  <v-list-item
                    v-bind="itemProps"
                    :prepend-icon="iconoRol(item.name)"
                  />
                </template>
              </v-autocomplete>
              <v-btn
                class="us__btn-verde"
                prepend-icon="mdi-plus"
                @click="agregarPosicion()"
              >
                Agregar
              </v-btn>
            </div>
            <div class="us__modulos">
              <h4 class="us__modulos-titulo">
                <v-icon size="20">
                  mdi-cube-outline
                </v-icon>
                Roles asignados ({{ rolesActivos.length }})
              </h4>
              <div class="us__chips">
                <v-chip
                  v-for="rol in rolesMostrados"
                  :key="rol.id_position"
                  class="us__chip"
                  variant="outlined"
                  :closable="!soloVer"
                  :close-label="`Quitar ${rol.name}`"
                  @click:close="eliminarPosition(rol)"
                >
                  <v-icon
                    start
                    color="success"
                  >
                    mdi-check-circle
                  </v-icon>
                  {{ rol.name }}
                </v-chip>
                <v-chip
                  v-if="rolesActivos.length > ROLES_VISIBLES"
                  class="us__chip us__chip--mas"
                  variant="tonal"
                  :prepend-icon="verTodosRoles ? 'mdi-minus' : 'mdi-plus'"
                  @click="verTodosRoles = !verTodosRoles"
                >
                  {{ verTodosRoles ? "Ver menos" : `Ver más (${rolesActivos.length - ROLES_VISIBLES})` }}
                </v-chip>
                <span
                  v-if="!rolesActivos.length"
                  class="us__vacio"
                >
                  El usuario aún no tiene roles.{{ soloVer ? "" : " Busca uno y pulsa Agregar." }}
                </span>
              </div>
            </div>
          </section>

          <!-- sucursal: solo si el usuario no tiene ninguna activa -->
          <section
            v-if="verSucursales"
            id="us-sucursales"
            class="us__card"
          >
            <header class="us__card-cab">
              <span class="us__card-icono"><v-icon size="22">mdi-office-building-outline</v-icon></span>
              <div>
                <h3 class="us__card-titulo">
                  Sucursales
                </h3>
                <p class="us__card-sub">
                  El usuario necesita al menos una sucursal
                </p>
              </div>
            </header>
            <div class="us__agregar us__agregar--borde">
              <!-- @vue-expect-error the value starts as an empty string -->
              <v-autocomplete
                v-model="itemSucursal"
                :items="securitysStore.lstSucursal"
                item-title="trade_name"
                item-value="id"
                label="Sucursal"
                placeholder="Busca una sucursal"
                return-object
                :error-messages="errSucursal"
                :item-props="(item) => ({ disabled: !item.status })"
                v-bind="CAMPO"
                prepend-inner-icon="mdi-office-building-outline"
                @update:model-value="errSucursal = ''"
              />
              <v-btn
                class="us__btn-verde"
                prepend-icon="mdi-plus"
                @click="agregarSucursal()"
              >
                Agregar
              </v-btn>
            </div>
            <v-data-table
              :headers="headersSucursal"
              :items="sucursalesActivas"
              item-value="id_branch"
              class="us__tabla"
              no-data-text="Sin sucursales asignadas"
              hide-default-footer
            >
              <template #[`item.action`]="{ item }">
                <v-btn
                  variant="text"
                  icon="mdi-delete-outline"
                  color="red"
                  :aria-label="`Quitar ${item.trade_name}`"
                  @click="eliminarbranch(item)"
                />
              </template>
            </v-data-table>
          </section>
        </v-col>
      </v-row>
    </v-form>

    <div class="us__importante">
      <v-icon size="22">
        mdi-information
      </v-icon>
      <span>
        <b>Importante:</b> el departamento permite al usuario ajustar los montos dentro de la liquidación de costos
        operativos (Control de Gastos): aunque se cotizan ciertos valores, durante la operación pueden surgir pequeños
        ajustes.
      </span>
    </div>

    <footer class="us__pie">
      <template v-if="soloVer">
        <v-btn
          variant="outlined"
          class="us__btn-pie"
          prepend-icon="mdi-arrow-left"
          @click="volverAlListado"
        >
          Volver al listado
        </v-btn>
        <v-btn
          v-if="can('listUser', 'MODIFICAR')"
          class="us__btn-pie us__btn-verde"
          prepend-icon="mdi-pencil"
          @click="irAEditar"
        >
          Editar
        </v-btn>
      </template>
      <template v-else>
        <v-btn
          variant="outlined"
          class="us__btn-pie"
          prepend-icon="mdi-close"
          @click="volverAlListado"
        >
          Cancelar
        </v-btn>
        <v-btn
          class="us__btn-pie us__btn-verde"
          prepend-icon="mdi-content-save"
          :loading="guardando"
          @click="guardarUsuario()"
        >
          Guardar Cambios
        </v-btn>
      </template>
    </footer>
  </div>
</template>

<style scoped>
/* centrado y de ancho contenido: no se estira en pantallas anchas */
.us {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding-bottom: 4px;
}
.us__cab {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 16px;
  padding: 10px 16px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 2px 10px rgb(15 23 42 / 5%);
}
.us__avatar {
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  font-size: 1.5rem;
  font-weight: 800;
  color: #fff;
  background: linear-gradient(160deg, #22c1bb 0%, #0e8f8a 100%);
  box-shadow: 0 6px 16px rgb(14 158 152 / 30%);
}
.us__nombre {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  color: #0f172a;
}
.us__rolestexto {
  margin: 2px 0 0;
  color: #475569;
}
.us__sep {
  align-self: stretch;
  width: 1px;
  background: #e2e8f0;
}
.us__estado {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 10px;
  font-weight: 700;
  font-size: 0.95rem;
}
.us__estado--on {
  color: #15803d;
  background: #dcfce7;
}
.us__estado--off {
  color: #64748b;
  background: #f1f5f9;
}
.us__fechas {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 0;
  padding: 8px 14px;
  border-radius: 12px;
  background: #f1f5f9;
  color: #334155;
  font-size: 0.85rem;
}
.us__fechas span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.us__fechas-sep {
  margin-left: 16px;
  padding-left: 16px;
  border-left: 1px solid #cbd5e1;
}
.us__cuerpo {
  margin: -6px;
}
.us__cuerpo > .v-col {
  padding: 6px;
}
.us__derecha {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.us__card {
  overflow: hidden;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 2px 10px rgb(15 23 42 / 5%);
}
.us__card-cab {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background: linear-gradient(90deg, #e6f6f5 0%, #f0f9f8 100%);
  border-bottom: 1px solid #d5eeec;
}
.us__card-icono {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(160deg, #22c1bb 0%, #0e8f8a 100%);
}
.us__card-titulo {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
  color: #0f172a;
}
.us__card-sub {
  margin: 0;
  font-size: 0.8rem;
  color: #475569;
}
.us__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  padding: 12px 16px;
}
.us__ancho {
  grid-column: 1 / -1;
}
.us__label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #1f2d3d;
}
.us :deep(.v-field--variant-outlined) {
  border-radius: 10px;
  background: #fff;
}
.us :deep(.v-field--error) {
  background: #fdecec;
}
.us :deep(.v-field__prepend-inner .v-icon) {
  color: #475569;
  opacity: 1;
}
.us__ayuda {
  margin: 4px 2px 0;
  font-size: 0.8rem;
  color: #64748b;
}
.us__btn-clave {
  height: 40px !important;
  border-radius: 10px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
.us__nota {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 16px 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: #e8f2fd;
  color: #1d4ed8;
  font-size: 0.875rem;
}
.us__modulos {
  margin: 0 16px 12px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #f1f6fb;
}
.us__modulos-titulo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 0.95rem;
  font-weight: 700;
  color: #1f2d3d;
}
.us__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.us__chip {
  background: #fff;
  font-weight: 600;
}
.us__chip--mas {
  color: #0e8f8a !important;
  background: #e6f6f5 !important;
}
.us__vacio {
  color: #64748b;
  font-size: 0.875rem;
}
.us__tabla {
  border-top: 1px solid #e2e8f0;
}
.us__agregar {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 0 16px 12px;
}
.us__agregar--borde {
  padding-top: 12px;
}
.us__agregar .v-input {
  flex: 1 1 auto;
}
.us__btn-verde {
  border-radius: 10px;
  background: linear-gradient(180deg, #14b3ad 0%, #0e9e98 100%) !important;
  color: #fff !important;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
.us__agregar .us__btn-verde {
  height: 40px !important;
}
.us__importante {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 16px;
  border-radius: 14px;
  background: #e3f1fc;
  border: 1px solid #c7e0f6;
  color: #1e3a5f;
  font-size: 0.85rem;
}
.us__importante .v-icon {
  color: #1d6fd8;
}
.us__importante b {
  color: #1d4ed8;
}
.us__pie {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 10px 0;
  background: linear-gradient(180deg, rgb(255 255 255 / 0%) 0%, #fff 30%);
}
.us__btn-pie {
  min-width: 140px;
  height: 42px !important;
  border-radius: 12px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
@media (max-width: 700px) {
  .us__grid {
    grid-template-columns: 1fr;
  }
  .us__sep {
    display: none;
  }
  .us__fechas-sep {
    margin-left: 0;
    padding-left: 0;
    border-left: 0;
  }
  .us__pie .v-btn {
    flex: 1 1 0;
    min-width: 0;
  }
}
</style>
