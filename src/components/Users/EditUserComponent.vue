<script setup lang="ts">
// Editar y Ver usuario comparten pantalla (diseño en FichaUsuario): pestañas Información personal y Acceso y permisos.
// Con "soloVer" todo queda en lectura y el botón de arriba lleva a Editar.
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
import FichaUsuario, { type PestanaFicha } from "./FichaUsuario.vue";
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

const tab = ref<PestanaFicha>("personal");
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

// abre la pestaña del primer campo con error y lo deja a la vista
async function mostrarError(selector = ".v-input--error") {
  await nextTick();
  const campo = (frmUsuario.value?.$el as HTMLElement | undefined)?.querySelector(selector);
  const pestana = campo?.closest<HTMLElement>("[data-tab]")?.dataset.tab;
  if (pestana) tab.value = pestana as PestanaFicha;
  await nextTick();
  campo?.scrollIntoView?.({ behavior: "smooth", block: "center" });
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
  <v-form
    v-if="mostrarflag"
    ref="frmUsuario"
    :readonly="soloVer"
    @submit.prevent
  >
    <FichaUsuario
      v-model:tab="tab"
      :titulo="soloVer ? 'Ficha de usuario' : 'Editar usuario'"
      :nombres="userStore.model.names"
      :apellido-paterno="userStore.model.surname"
      :apellido-materno="userStore.model.second_surname"
      :subtitulo="subtitulo"
      :activo="activo"
      :creado="userStore.model.fecha_creacion"
      :actualizado="userStore.model.fecha_actualizacion"
    >
      <template #acciones>
        <v-btn
          variant="outlined"
          class="us__btn"
          prepend-icon="mdi-arrow-left"
          @click="volverAlListado"
        >
          Volver al listado
        </v-btn>
        <v-btn
          v-if="!soloVer"
          class="us__btn us__btn--verde"
          prepend-icon="mdi-content-save"
          :loading="guardando"
          @click="guardarUsuario()"
        >
          Guardar Cambios
        </v-btn>
        <v-btn
          v-else-if="can('listUser', 'MODIFICAR')"
          class="us__btn us__btn--verde"
          prepend-icon="mdi-pencil"
          @click="irAEditar"
        >
          Editar usuario
        </v-btn>
      </template>

      <template #personal>
        <div class="us__grid">
          <div class="us__c3">
            <label
              class="us__label"
              for="us-id_document"
            >Tipo de documento (*)</label>
            <v-autocomplete
              id="us-id_document"
              v-model="userStore.model.id_document"
              :items="appStore.itemsDocumentsPais"
              item-title="description"
              item-value="id"
              :rules="[requerido]"
              placeholder="Seleccione el tipo"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c3">
            <label
              class="us__label"
              for="us-document"
            >N.º de documento (*)</label>
            <v-text-field
              id="us-document"
              v-model="userStore.model.document"
              :rules="[requerido]"
              placeholder="Ingrese documento"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-names"
            >Nombres (*)</label>
            <v-text-field
              id="us-names"
              v-model="userStore.model.names"
              :rules="[requerido]"
              placeholder="Ingrese nombres"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-surname"
            >Apellido paterno (*)</label>
            <v-text-field
              id="us-surname"
              v-model="userStore.model.surname"
              :rules="[requerido]"
              placeholder="Ingrese apellido paterno"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-second_surname"
            >Apellido materno</label>
            <v-text-field
              id="us-second_surname"
              v-model="userStore.model.second_surname"
              placeholder="Ingrese apellido materno"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c3">
            <label
              class="us__label"
              for="us-birthday"
            >Fecha de nacimiento</label>
            <FormatFecha
              id="us-birthday"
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
          <div class="us__c3">
            <label
              class="us__label"
              for="us-id_sex"
            >Sexo (*)</label>
            <v-autocomplete
              id="us-id_sex"
              v-model="userStore.model.id_sex"
              :items="appStore.itemsSex"
              item-title="name"
              item-value="id"
              :item-props="(item) => ({ disabled: item.status != 1 })"
              :rules="[requerido]"
              placeholder="Seleccione"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-phone"
            >Teléfono (*)</label>
            <v-text-field
              id="us-phone"
              v-model="userStore.model.phone"
              :rules="[requerido]"
              placeholder="Ingrese teléfono"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-email"
            >Correo personal</label>
            <v-text-field
              id="us-email"
              v-model="userStore.model.email"
              title="Es el correo con el que se creó el usuario; no se cambia aquí."
              disabled
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-email_corporativo"
            >Correo corporativo</label>
            <v-text-field
              id="us-email_corporativo"
              v-model="userStore.model.email_corporativo"
              type="email"
              :rules="[correoValido]"
              placeholder="nombre@empresa.com"
              v-bind="CAMPO"
            />
            <p class="us__ayuda">
              Va en copia oculta (CCO) del Aviso de llegada que envía este usuario.
            </p>
          </div>
          <div class="us__c3">
            <label
              class="us__label"
              for="us-id_pais"
            >País (*)</label>
            <!-- @vue-expect-error the Pais type does not declare status -->
            <v-autocomplete
              id="us-id_pais"
              v-model="userStore.model.id_pais"
              :items="appStore.itemsPais"
              item-title="name"
              item-value="id"
              :item-props="(item) => ({ disabled: item.status != 1 })"
              :rules="[requerido]"
              placeholder="Seleccione el país"
              v-bind="CAMPO"
              @update:model-value="ObtenerEstados(userStore.model.id_pais)"
            />
          </div>
          <div
            v-if="userStore.model.id_pais"
            class="us__c3"
          >
            <label
              class="us__label"
              for="us-id_state"
            >Estado (Región) (*)</label>
            <v-autocomplete
              id="us-id_state"
              v-model="userStore.model.id_state"
              :items="appStore.itemsState"
              item-title="name"
              item-value="id"
              :loading="loadingEstado"
              :item-props="(item) => ({ disabled: item.status != 1 })"
              placeholder="Seleccione el estado"
              v-bind="CAMPO"
              @update:model-value="ObtenerCity(userStore.model.id_state)"
            />
          </div>
          <div
            v-if="userStore.model.id_state"
            class="us__c3"
          >
            <label
              class="us__label"
              for="us-id_city"
            >Ciudad (*)</label>
            <v-autocomplete
              id="us-id_city"
              v-model="userStore.model.id_city"
              :items="appStore.itemsCity"
              item-title="name"
              item-value="id"
              :loading="loadingCity"
              :item-props="(item) => ({ disabled: item.status != 1 })"
              placeholder="Seleccione la ciudad"
              v-bind="CAMPO"
              @update:model-value="ObtenerDistrito(userStore.model.id_city)"
            />
          </div>
          <div
            v-if="userStore.model.id_city"
            class="us__c3"
          >
            <label
              class="us__label"
              for="us-id_town"
            >Distrito (*)</label>
            <v-autocomplete
              id="us-id_town"
              v-model="userStore.model.id_town"
              :items="appStore.itemsTown"
              item-title="name"
              item-value="id"
              :loading="loadingDistrito"
              :item-props="(item) => ({ disabled: item.status != 1 })"
              placeholder="Seleccione el distrito"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c6">
            <label
              class="us__label"
              for="us-address"
            >Dirección (*)</label>
            <v-text-field
              id="us-address"
              v-model="userStore.model.address"
              :rules="[requerido]"
              placeholder="Ingrese dirección"
              v-bind="CAMPO"
            />
          </div>
        </div>
      </template>

      <template #acceso>
        <section
          id="us-roles"
          class="us__seccion"
        >
          <h3 class="us__subtitulo">
            {{ soloVer ? "Roles" : "Asignar un rol" }}
          </h3>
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
              placeholder="Selecciona un rol"
              aria-label="Selecciona un rol"
              :error-messages="errPosition"
              v-bind="CAMPO"
              @update:model-value="errPosition = ''"
            />
            <v-btn
              class="us__btn us__btn--verde"
              prepend-icon="mdi-plus"
              @click="agregarPosicion()"
            >
              Asignar rol
            </v-btn>
          </div>
          <div class="us__asignados">
            <h4 class="us__asignados-titulo">
              {{ rolesActivos.length > 1 ? "Roles asignados" : "Rol asignado" }}
            </h4>
            <div class="us__chips">
              <v-chip
                v-for="rol in rolesMostrados"
                :key="rol.id_position"
                class="us__chip"
                variant="flat"
                :closable="!soloVer"
                :close-label="`Quitar ${rol.name}`"
                @click:close="eliminarPosition(rol)"
              >
                {{ rol.name }}
              </v-chip>
              <v-chip
                v-if="rolesActivos.length > ROLES_VISIBLES"
                class="us__chip us__chip--mas"
                variant="flat"
                :prepend-icon="verTodosRoles ? 'mdi-minus' : 'mdi-plus'"
                @click="verTodosRoles = !verTodosRoles"
              >
                {{ verTodosRoles ? "Ver menos" : `Ver más (${rolesActivos.length - ROLES_VISIBLES})` }}
              </v-chip>
              <span
                v-if="!rolesActivos.length"
                class="us__vacio"
              >
                El usuario aún no tiene roles.{{ soloVer ? "" : " Elige uno y pulsa Asignar rol." }}
              </span>
            </div>
          </div>
        </section>

        <section class="us__seccion">
          <h3 class="us__subtitulo">
            Departamento
          </h3>
          <v-radio-group
            v-model="userStore.model.departamento"
            :rules="[requerido]"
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
          <div class="us__nota">
            <v-icon size="20">
              mdi-information
            </v-icon>
            <span>
              <b>Importante:</b> el departamento permite al usuario ajustar los montos dentro de la liquidación de
              costos operativos (Control de Gastos): aunque se cotizan ciertos valores, durante la operación pueden
              surgir pequeños ajustes.
            </span>
          </div>
        </section>

        <section class="us__seccion">
          <h3 class="us__subtitulo">
            Cuenta
          </h3>
          <div class="us__grid">
            <div class="us__c3">
              <label
                class="us__label"
                for="us-users"
              >Usuario (inicio de sesión)</label>
              <v-text-field
                id="us-users"
                :model-value="userStore.model.users || userStore.model.email"
                disabled
                v-bind="CAMPO"
              />
            </div>
            <div class="us__c3">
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
            <div
              v-if="!soloVer"
              class="us__c3"
            >
              <label
                class="us__label"
                for="us-clave"
              >Clave</label>
              <v-btn
                v-if="!userStore.model.cambiarClave"
                variant="outlined"
                class="us__btn"
                prepend-icon="mdi-key-variant"
                @click="cambiarClave(true)"
              >
                Cambiar clave
              </v-btn>
              <v-btn
                v-else
                variant="text"
                color="red"
                class="us__btn"
                prepend-icon="mdi-close"
                @click="cambiarClave(false)"
              >
                No cambiar la clave
              </v-btn>
            </div>
            <template v-if="userStore.model.cambiarClave && !soloVer">
              <div class="us__c3">
                <label
                  class="us__label"
                  for="us-clave"
                >Nueva clave (*)</label>
                <v-text-field
                  id="us-clave"
                  v-model="userStore.model.clave"
                  :type="espassword ? 'password' : 'text'"
                  :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                  :rules="passwordRules"
                  placeholder="Mínimo 8 caracteres"
                  autocomplete="new-password"
                  v-bind="CAMPO"
                  @click:append-inner="espassword = !espassword"
                />
              </div>
              <div class="us__c3">
                <label
                  class="us__label"
                  for="us-confirmclave"
                >Repite la nueva clave (*)</label>
                <v-text-field
                  id="us-confirmclave"
                  v-model="userStore.model.confirmclave"
                  :type="espassword ? 'password' : 'text'"
                  :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                  :rules="[matchesPassword(() => userStore.model.clave)]"
                  placeholder="Repite la clave"
                  autocomplete="new-password"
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

        <!-- sucursal: solo si el usuario no tiene ninguna activa -->
        <section
          v-if="verSucursales"
          id="us-sucursales"
          class="us__seccion"
        >
          <h3 class="us__subtitulo">
            Sucursales
          </h3>
          <div class="us__agregar">
            <!-- @vue-expect-error the value starts as an empty string -->
            <v-autocomplete
              v-model="itemSucursal"
              :items="securitysStore.lstSucursal"
              item-title="trade_name"
              item-value="id"
              placeholder="Selecciona una sucursal"
              aria-label="Selecciona una sucursal"
              return-object
              :error-messages="errSucursal"
              :item-props="(item) => ({ disabled: !item.status })"
              v-bind="CAMPO"
              @update:model-value="errSucursal = ''"
            />
            <v-btn
              class="us__btn us__btn--verde"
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
            class="mt-3"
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
      </template>
    </FichaUsuario>
  </v-form>
</template>
