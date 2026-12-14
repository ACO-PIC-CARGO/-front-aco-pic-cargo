<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from "vue";
import { useRoute } from "vue-router";
import { useAppStore } from "@/stores/app";
import Swal from "sweetalert2";
import { useRolesStore } from "@/stores/roles";
import { useSecuritysStore } from "@/stores/securitys";
import { useUserStore } from "@/stores/user";
import type { RoleOption } from "@/types/roles";
import type { UsuarioPosicion, UsuarioSucursal } from "@/types/seguridad";
import type { SucursalSesion } from "@/types/sesion";
import { matchesPassword, passwordRules } from "./passwordRules";

const route = useRoute();
const appStore = useAppStore();
const userStore = useUserStore();
const rolesStore = useRolesStore();
const securitysStore = useSecuritysStore();

const tab = ref("personal");
const TABS = [
  { value: "personal", title: "Personal", icon: "mdi-account" },
  { value: "datos", title: "Datos del Usuario", icon: "mdi-database" },
  { value: "posicion", title: "Módulos a Usar", icon: "mdi-puzzle" },
] as const;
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
const headersPosition = [
  { title: "Rol", key: "name" },
  { title: "Acción", key: "action", align: "center", sortable: false },
] as const;

const headersSucursal = [
  { title: "Documento", key: "document" },
  { title: "Nombre", key: "trade_name" },
  { title: "Acción", key: "action" },
] as const;
const itemPositon = ref<RoleOption | "">("");
const errPosition = ref("");
const errUsers = ref("");
const errEmail = ref("");
const itemSucursal = ref<SucursalSesion | "">("");
const errSucursal = ref("");
const loadingEstado = ref(false);
const loadingCity = ref(false);
const loadingDistrito = ref(false);
const snackbar = ref(false);
const mostrarposicionesflag = ref(true);
const mostrarsucursal = ref(true);
const mostrarflag = ref(false);
const espassword = ref(true);
const frmPersonal = useTemplateRef("frmPersonal");
const frmDatos = useTemplateRef("frmDatos");
const requerido = (v: unknown) => !!String(v ?? "").trim() || "Dato Requerido";
const correoValido = (v: unknown) =>
  !String(v ?? "").trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v).trim()) || "Escribe un correo válido (ej. nombre@empresa.com)";
const frmPosicion = useTemplateRef("frmPosicion");
const frmSucursal = useTemplateRef("frmSucursal");
let savedRoleIds = new Set<number | undefined>();
let savedBranchIds = new Set<number | undefined>();

onMounted(async () => {
  userStore.model.id = route.params.id as string;
  appStore.spiner = true;
  await userStore.GetVerUsers();
  savedRoleIds = new Set(userStore.positions.map((role) => role.id_position));
  savedBranchIds = new Set(userStore.sucursales.map((sucursal) => sucursal.id_branch));
  await appStore._getDocumentsPais();
  await appStore._getPais();
  await appStore._getSex();
  await rolesStore.fetchRoleOptions();
  await securitysStore.CargarBranch();
  await appStore._getState(userStore.model.id_pais);
  await appStore._getCity(userStore.model.id_state);
  await appStore._getTown(userStore.model.id_city);
  appStore.spiner = false;
  mostrarflag.value = true;
});

// 10705871171

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function validarUser() {
  errUsers.value = "";
  appStore.spiner = true;
  const res = (await userStore.validateUserUsuario())!;
  if (res.estadoflag == true) {
    errUsers.value = res.mensaje;
    userStore.model.users = "";
  }
  appStore.spiner = false;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function validarEmail() {
  errEmail.value = "";
  appStore.spiner = true;
  const res = (await userStore.validateEmailUsuario())!;
  if (res.estadoflag == true) {
    errEmail.value = res.mensaje;
    userStore.model.email = "";
  }
  appStore.spiner = false;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function validarDocument() {
  // this.errUsers = "";
  if (!!userStore.model.id_document && !!userStore.model.document) {
    appStore.spiner = true;
    const res = (await userStore.validateDocumentUsuario())!;
    appStore.spiner = false;

    if (res.estadoflag == true) {
      Swal.fire({
        icon: "question",
        title: "Pregunta",
        text: res.mensaje,
        allowEnterKey: false,
        allowOutsideClick: false,
        confirmButtonText: "Si",
        cancelButtonText: "No",
        showCancelButton: true,
        cancelButtonColor: "red",
        confirmButtonColor: "green",
      }).then(async (respuesta) => {
        if (respuesta.isConfirmed) {
          appStore.spiner = true;
          userStore.model.id_entitie = res.data[0]!.id_entitie;
          userStore.model.address = res.data[0]!.address;
          userStore.model.birthday = res.data[0]!.birthday;
          userStore.model.estadoflag = res.data[0]!.estadoflag;
          userStore.model.id_city = res.data[0]!.id_city;
          userStore.model.id_pais = res.data[0]!.id_pais;
          userStore.model.id_sex = res.data[0]!.id_sex;
          userStore.model.id_state = res.data[0]!.id_state;
          userStore.model.id_town = res.data[0]!.id_town;
          userStore.model.names = res.data[0]!.names;
          userStore.model.second_surname = res.data[0]!.second_surname;
          userStore.model.socialprincipal = res.data[0]!.socialprincipal;
          userStore.model.socialsecundary = res.data[0]!.socialsecundary;
          userStore.model.surname = res.data[0]!.surname;
          await appStore._getState(res.data[0]!.id_pais);
          await appStore._getCity(res.data[0]!.id_state);
          await appStore._getTown(res.data[0]!.id_city);
          appStore.spiner = false;
        }
        if (respuesta.isDismissed) {
          userStore.model.document = "";
        }
      });
    }
    appStore.spiner = false;
  }
  // if (res.estadoflag == true) {
  //   this.errUsers = res.mensaje;
  //   this.$store.state.user.model.users = "";
  // }
}

async function agregarSucursal() {
  errSucursal.value = "";
  if ((await frmSucursal.value!.validate()).valid) {
    const selected = itemSucursal.value as SucursalSesion;
    if (userStore.sucursales.some((v) => v.id_branch == selected.id)) {
      if (userStore.sucursales.some((v) => v.id_branch == selected.id && !v.status)) {
        userStore.sucursales.filter((v) => v.id_branch == selected.id && !v.status)[0]!.status = true;
      } else {
        errSucursal.value = "La sucursal ya se encuentra asignada.";
      }
    } else {
      userStore.sucursales.push({ ...selected, id_branch: selected.id, status: true });
    }
    mostrarsucursal.value = false;
    mostrarsucursal.value = true;
  }
}
async function agregarPosicion() {
  errPosition.value = "";

  if ((await frmPosicion.value!.validate()).valid) {
    const selected = itemPositon.value as RoleOption;
    if (userStore.positions.some((v) => v.id_position == selected.id)) {
      if (userStore.positions.some((v) => v.id_position == selected.id && !v.status)) {
        userStore.positions.filter((v) => v.id_position == selected.id)[0]!.status = true;
      } else {
        errPosition.value = "Este rol ya está asignado al usuario.";
      }
    } else {
      userStore.positions.push({ ...selected, id_position: selected.id, status: true });
    }
  }
  mostrarposicionesflag.value = false;
  mostrarposicionesflag.value = true;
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
  mostrarposicionesflag.value = false;
  mostrarposicionesflag.value = true;
}
function eliminarbranch(sucursal: UsuarioSucursal) {
  removeUnsavedOrSwitchOff(userStore.sucursales, sucursal, savedBranchIds.has(sucursal.id_branch));
  mostrarsucursal.value = false;
  mostrarsucursal.value = true;
}

async function guardarUsuario() {
  // los formularios están siempre montados (eager): se revisan ambos y se abre la pestaña con el error
  if (!(await frmPersonal.value!.validate()).valid) {
    tab.value = "personal";
    return false;
  }
  if ((await frmDatos.value!.validate()).valid) {
    if (userStore.positions.filter((v) => !!v.status).length == 0) {
      errPosition.value = "Es necesario asignar al menos una Position, al usuario";
      tab.value = "posicion";
      return false;
    }
    if (userStore.sucursales.filter((v) => !!v.status).length == 0) {
      errSucursal.value = "Es necesario asignar al menos una Sucursal, al usuario";
      tab.value = "sucursal";
      return false;
    }

    await userStore.ActualizarUsers();
  } else {
    tab.value = "datos";
  }
}
</script>

<template>
  <v-card
    class="eu pa-4"
    v-if="mostrarflag"
  >
    <v-tabs
      v-model="tab"
      grow
      class="eu__tabs"
      hide-slider
    >
      <v-tab
        v-for="t in TABS"
        :key="t.value"
        :value="t.value"
        class="eu__tab"
        :prepend-icon="t.icon"
      >
        {{ t.title }}
      </v-tab>
    </v-tabs>

    <v-tabs-window v-model="tab">
      <!-- Personal: datos de la persona (table_entities) -->
      <v-tabs-window-item
        value="personal"
        class="eu__panel"
        eager
      >
        <v-form ref="frmPersonal">
          <v-row density="compact">
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-card-account-details-outline</v-icon>Tipo de Documento (*)</label>
              <v-autocomplete
                :items="appStore.itemsDocumentsPais"
                item-title="description"
                item-value="id"
                v-model="userStore.model.id_document"
                :rules="[requerido]"
                prepend-inner-icon="mdi-cellphone"
                placeholder="Seleccione el tipo"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-card-account-details-outline</v-icon>Documento (*)</label>
              <v-text-field
                v-model="userStore.model.document"
                :rules="[requerido]"
                prepend-inner-icon="mdi-card-account-details"
                placeholder="Ingrese documento"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              md="4"
              class="eu__acciones"
            >
              <v-btn
                class="eu__guardar"
                size="large"
                prepend-icon="mdi-content-save"
                @click="guardarUsuario()"
              >
                Guardar
              </v-btn>
            </v-col>

            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-account-outline</v-icon>Nombres (*)</label>
              <v-text-field
                v-model="userStore.model.names"
                :rules="[requerido]"
                prepend-inner-icon="mdi-account-outline"
                placeholder="Ingrese nombres"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-account-outline</v-icon>Apellido Paterno (*)</label>
              <v-text-field
                v-model="userStore.model.surname"
                :rules="[requerido]"
                prepend-inner-icon="mdi-account-outline"
                placeholder="Ingrese apellido paterno"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-account-supervisor-outline</v-icon>Apellido Materno</label>
              <v-text-field
                v-model="userStore.model.second_surname"
                prepend-inner-icon="mdi-account-outline"
                placeholder="Ingrese apellido materno"
                v-bind="CAMPO"
              />
            </v-col>

            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-phone-outline</v-icon>Teléfono (*)</label>
              <v-text-field
                v-model="userStore.model.phone"
                :rules="[requerido]"
                prepend-inner-icon="mdi-phone"
                placeholder="Ingrese teléfono"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-email-open-outline</v-icon>Correo personal</label>
              <v-text-field
                v-model="userStore.model.email"
                prepend-inner-icon="mdi-email-outline"
                title="Es el correo con el que se creó el usuario; no se cambia aquí."
                disabled
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-calendar-month-outline</v-icon>Fecha Nacimiento</label>
              <v-text-field
                type="date"
                v-model="userStore.model.birthday"
                prepend-inner-icon="mdi-calendar-blank-outline"
                v-bind="CAMPO"
              />
            </v-col>

            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-gender-male-female</v-icon>Sexo (*)</label>
              <v-autocomplete
                :items="appStore.itemsSex"
                item-title="name"
                item-value="id"
                :rules="[requerido]"
                :item-props="(item) => ({ disabled: item.status != 1 })"
                v-model="userStore.model.id_sex"
                prepend-inner-icon="mdi-gender-male"
                placeholder="Seleccione"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-earth</v-icon>País (*)</label>
              <!-- @vue-expect-error the Pais type does not declare status -->
              <v-autocomplete
                :items="appStore.itemsPais"
                v-model="userStore.model.id_pais"
                item-title="name"
                item-value="id"
                @update:model-value="ObtenerEstados(userStore.model.id_pais)"
                :item-props="(item) => ({ disabled: item.status != 1 })"
                :rules="[requerido]"
                prepend-inner-icon="mdi-web"
                placeholder="Seleccione el país"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
              v-if="userStore.model.id_pais"
            >
              <label class="eu__label"><v-icon size="18">mdi-map-outline</v-icon>Estado (Región) (*)</label>
              <v-autocomplete
                :items="appStore.itemsState"
                v-model="userStore.model.id_state"
                item-title="name"
                item-value="id"
                :loading="loadingEstado"
                @update:model-value="ObtenerCity(userStore.model.id_state)"
                :item-props="(item) => ({ disabled: item.status != 1 })"
                prepend-inner-icon="mdi-map-marker-outline"
                placeholder="Estado"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
              v-if="userStore.model.id_state"
            >
              <label class="eu__label"><v-icon size="18">mdi-city-variant-outline</v-icon>Ciudad (*)</label>
              <v-autocomplete
                :items="appStore.itemsCity"
                v-model="userStore.model.id_city"
                item-title="name"
                item-value="id"
                :loading="loadingCity"
                @update:model-value="ObtenerDistrito(userStore.model.id_city)"
                :item-props="(item) => ({ disabled: item.status != 1 })"
                prepend-inner-icon="mdi-city"
                placeholder="Ciudad"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
              v-if="userStore.model.id_city"
            >
              <label class="eu__label"><v-icon size="18">mdi-map-marker-radius-outline</v-icon>Distrito (*)</label>
              <v-autocomplete
                :items="appStore.itemsTown"
                v-model="userStore.model.id_town"
                item-title="name"
                item-value="id"
                :loading="loadingDistrito"
                :item-props="(item) => ({ disabled: item.status != 1 })"
                prepend-inner-icon="mdi-map-marker"
                placeholder="Distrito"
                v-bind="CAMPO"
              />
            </v-col>
            <v-col cols="12">
              <label class="eu__label"><v-icon size="18">mdi-home</v-icon>Dirección (*)</label>
              <v-text-field
                v-model="userStore.model.address"
                :rules="[requerido]"
                prepend-inner-icon="mdi-home"
                placeholder="Ingrese dirección"
                v-bind="CAMPO"
              />
            </v-col>
          </v-row>
        </v-form>
      </v-tabs-window-item>

      <!-- Datos del usuario (table_users) -->
      <v-tabs-window-item
        value="datos"
        class="eu__panel"
        eager
      >
        <v-form ref="frmDatos">
          <v-row density="compact">
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-account-key-outline</v-icon>Usuario (inicio de sesión)</label>
              <v-text-field
                :model-value="userStore.model.users || userStore.model.email"
                prepend-inner-icon="mdi-account-circle-outline"
                disabled
                v-bind="CAMPO"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-email-open-outline</v-icon>Correo corporativo</label>
              <v-text-field
                v-model="userStore.model.email_corporativo"
                type="email"
                :rules="[correoValido]"
                prepend-inner-icon="mdi-email-outline"
                placeholder="nombre@empresa.com"
                v-bind="CAMPO"
              />
              <p class="eu__ayuda">
                Va en copia oculta (CCO) del Aviso de llegada que envía este usuario.
              </p>
            </v-col>
            <v-col
              cols="12"
              md="4"
              class="eu__acciones"
            >
              <v-btn
                class="eu__guardar"
                size="large"
                prepend-icon="mdi-content-save"
                @click="guardarUsuario()"
              >
                Guardar
              </v-btn>
            </v-col>

            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-toggle-switch-outline</v-icon>Estado</label>
              <div class="eu__caja">
                <v-switch
                  hide-details
                  color="teal"
                  density="compact"
                  :label="userStore.model.status == 1 ? 'Activo' : 'Inactivo'"
                  v-model="userStore.model.status"
                  :true-value="1"
                  :false-value="0"
                />
              </div>
            </v-col>
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <label class="eu__label"><v-icon size="18">mdi-lock-reset</v-icon>Clave</label>
              <div class="eu__caja">
                <v-checkbox
                  label="Cambiar clave"
                  hide-details
                  density="compact"
                  color="teal"
                  v-model="userStore.model.cambiarClave"
                />
              </div>
            </v-col>
            <v-col
              cols="12"
              md="4"
            />
            <template v-if="userStore.model.cambiarClave">
              <v-col
                cols="12"
                sm="6"
                md="4"
              >
                <label class="eu__label"><v-icon size="18">mdi-lock-outline</v-icon>Nueva clave (*)</label>
                <v-text-field
                  :type="espassword ? 'password' : 'text'"
                  v-model="userStore.model.clave"
                  :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                  @click:append-inner="espassword = !espassword"
                  :rules="passwordRules"
                  prepend-inner-icon="mdi-lock"
                  placeholder="Mínimo 8 caracteres"
                  v-bind="CAMPO"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
                md="4"
              >
                <label class="eu__label"><v-icon size="18">mdi-lock-check-outline</v-icon>Repite la nueva clave (*)</label>
                <v-text-field
                  :type="espassword ? 'password' : 'text'"
                  :append-inner-icon="!espassword ? 'mdi-eye' : 'mdi-eye-off'"
                  v-model="userStore.model.confirmclave"
                  @click:append-inner="espassword = !espassword"
                  :rules="[matchesPassword(() => userStore.model.clave)]"
                  prepend-inner-icon="mdi-lock-check"
                  placeholder="Repite la clave"
                  v-bind="CAMPO"
                />
              </v-col>
            </template>
          </v-row>
        </v-form>
      </v-tabs-window-item>

      <!-- Módulos a usar: roles y departamento -->
      <v-tabs-window-item
        value="posicion"
        class="eu__panel"
      >
        <v-form ref="frmPosicion">
          <v-row
            density="compact"
            class="align-center"
          >
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <!-- @vue-expect-error the value starts as an empty string -->
              <v-autocomplete
                :items="rolesStore.options"
                item-title="name"
                item-value="id"
                v-model="itemPositon"
                return-object
                label="Rol"
                placeholder="Busca un rol"
                :rules="[(v) => !!v || 'Dato Requerido']"
                :error-messages="errPosition"
                variant="outlined"
                density="comfortable"
                color="teal"
              >
                <template #item="{ props: itemProps, item }">
                  <v-list-item
                    v-bind="itemProps"
                    :prepend-icon="iconoRol(item.name)"
                  />
                </template>
              </v-autocomplete>
            </v-col>
            <v-col
              cols="auto"
              class="eu__agregar"
            >
              <v-btn
                class="eu__guardar"
                prepend-icon="mdi-plus"
                @click="agregarPosicion()"
              >
                Agregar
              </v-btn>
            </v-col>
            <v-spacer />
            <v-col
              cols="auto"
              class="eu__agregar"
            >
              <v-btn
                class="eu__guardar"
                prepend-icon="mdi-content-save-outline"
                @click="guardarUsuario()"
              >
                Guardar
              </v-btn>
            </v-col>
          </v-row>
        </v-form>
        <v-row>
          <v-col
            cols="12"
            v-if="mostrarposicionesflag"
          >
            <v-data-table
              :headers="headersPosition"
              :items="userStore.positions.filter((v) => !!v.status)"
              item-value="id"
              class="eu__tabla"
              no-data-text="El usuario aún no tiene roles. Busca uno y pulsa Agregar."
            >
              <template #[`item.name`]="{ item }">
                <v-chip
                  color="light-blue"
                  variant="tonal"
                  class="font-weight-bold"
                  :prepend-icon="iconoRol(item.name)"
                >
                  {{ item.name }}
                </v-chip>
              </template>
              <template #[`item.action`]="{ item }">
                <v-btn
                  variant="text"
                  icon
                  color="red"
                  :aria-label="`Quitar ${item.name}`"
                  @click="eliminarPosition(item)"
                >
                  <v-icon>mdi-delete-outline</v-icon>
                </v-btn>
              </template>
            </v-data-table>
          </v-col>

          <v-col cols="12">
            <label class="eu__label"><v-icon size="18">mdi-office-building-outline</v-icon>Departamento</label>
            <v-radio-group
              :rules="[(v) => !!v || 'Dato Requerido']"
              v-model="userStore.model.departamento"
              inline
              color="teal"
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
            <v-alert
              type="info"
              variant="tonal"
              density="compact"
              class="mt-2"
            >
              <b>Nota importante:</b> esta acción permitirá al usuario ajustar los montos dentro de la liquidación de
              costos operativos (Control de Gastos). Es necesario porque, aunque inicialmente se cotizan ciertos valores,
              pueden surgir pequeños ajustes durante la operación que requieren modificación.
            </v-alert>
          </v-col>
        </v-row>
      </v-tabs-window-item>
      <v-tabs-window-item
        value="sucursal"
        class="px-5 py-5 items"
      >
        <v-form ref="frmSucursal">
          <v-row>
            <v-col
              cols="4"
              class="my-auto"
            >
              <!-- @vue-expect-error the value starts as an empty string -->
              <v-autocomplete
                :items="securitysStore.lstSucursal"
                v-model="itemSucursal"
                item-title="trade_name"
                item-value="id"
                density="compact"
                placeholder="Sucursal"
                label="Sucursal"
                :rules="[(v) => !!v || 'Dato Requerido']"
                return-object
                :error-messages="errSucursal"
                :item-props="(item) => ({ disabled: !item.status })"
              />
            </v-col>
            <v-col
              cols="4"
              class="my-auto"
            >
              <v-btn
                @click="agregarSucursal()"
                size="small"
                color="success"
              >
                Agregar
              </v-btn>
            </v-col>
          </v-row>
        </v-form>
        <v-row>
          <v-col
            cols="12"
            v-if="mostrarsucursal"
          >
            <v-data-table
              :headers="headersSucursal"
              :items="userStore.sucursales.filter((v) => !!v.status)"
              item-value="id"
            >
              <template #[`item.action`]="{ item }">
                <v-btn
                  variant="text"
                  icon
                  color="red"
                  @click="eliminarbranch(item)"
                >
                  <v-icon>mdi-delete</v-icon>
                </v-btn>
              </template>
            </v-data-table>
          </v-col>
        </v-row>
      </v-tabs-window-item>
    </v-tabs-window>

    <v-snackbar
      v-model="snackbar"
      variant="outlined"
      vertical
      color="info"
    >
      El departamento, define como se comportará el usuario para el llendo de
      montos (Pricing u Operaciones) , en el CONTROL DE GASTOS

      <template #actions>
        <v-btn
          variant="text"
          color="red"
          @click="snackbar = false"
        >
          Close
        </v-btn>
      </template>
    </v-snackbar>
  </v-card>
</template>

<style scoped>
.eu {
  width: 100%;
  max-width: 100%;
  border-radius: 16px;
}
.eu__tabs {
  border-radius: 12px;
  background: #eef2f6;
}
.eu__tab {
  border-radius: 12px 12px 0 0;
  color: #1f2d3d;
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
}
.eu__tab.v-tab--selected {
  background: linear-gradient(180deg, #14b3ad 0%, #0e9e98 100%);
  color: #fff;
  box-shadow: inset 0 -4px 0 #0b7f7a;
}
.eu__panel {
  min-height: 60vh;
  padding: 16px 8px 8px;
}
.eu__label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 0 4px;
  font-size: 0.9rem;
  font-weight: 600;
  color: #1f2d3d;
}
.eu__label .v-icon {
  color: #334155;
}
.eu__panel :deep(.v-field--variant-outlined) {
  border-radius: 10px;
  background: #fff;
}
.eu__panel :deep(.v-field--error) {
  background: #fdecec;
}
.eu__ayuda {
  margin: 4px 2px 0;
  font-size: 0.8rem;
  color: #64748b;
}
.eu__caja {
  display: flex;
  align-items: center;
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid rgb(0 0 0 / 22%);
  border-radius: 10px;
}
.eu__acciones {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding-top: 18px !important;
}
.eu__agregar {
  padding-bottom: 22px !important;
}
.eu__guardar {
  border-radius: 10px;
  background: linear-gradient(180deg, #14b3ad 0%, #0e9e98 100%);
  color: #fff !important;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  box-shadow: 0 4px 12px rgb(14 158 152 / 30%);
}
.eu__tabla {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}
.eu__tabla :deep(thead th) {
  background: #f8fafc;
  font-weight: 700 !important;
}
@media (max-width: 959px) {
  .eu__panel {
    min-height: auto;
  }
  .eu__acciones {
    justify-content: stretch;
    padding-top: 4px !important;
  }
  .eu__acciones .v-btn {
    width: 100%;
  }
}
</style>
