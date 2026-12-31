<script setup lang="ts">
// Nuevo usuario: mismo diseño que Editar / Ver (FichaUsuario). Cada pestaña es su propio formulario, para que
// "Siguiente" revise solo los datos personales.
import { computed, onBeforeMount, onMounted, ref, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import Swal from "sweetalert2";
import { useRolesStore } from "@/stores/roles";
import { useSecuritysStore } from "@/stores/securitys";
import { useUserStore } from "@/stores/user";
import type { RoleOption } from "@/types/roles";
import type { SucursalSesion } from "@/types/sesion";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import FichaUsuario, { type PestanaFicha } from "./FichaUsuario.vue";
import { matchesPassword, passwordRules } from "./passwordRules";

const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();
const rolesStore = useRolesStore();
const securitysStore = useSecuritysStore();

const verClave = ref(false);
const confirverClave = ref(false);
const tab = ref<PestanaFicha>("personal");
// campos con borde, compactos y con el mensaje de error solo cuando hay error (igual que Editar)
const CAMPO = { variant: "outlined", density: "compact", color: "teal", hideDetails: "auto" } as const;
const requerido = (v: unknown) => !!v || "Dato Requerido";
const correoValido = (v: unknown) =>
  !String(v ?? "").trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v).trim()) || "Escribe un correo válido (ej. nombre@empresa.com)";

const itemPositon = ref<RoleOption | "">("");
const errPosition = ref("");
const errUsers = ref("");
const errEmail = ref("");
const itemSucursal = ref<SucursalSesion | "">("");
const errSucursal = ref("");
const loadingEstado = ref(false);
const loadingCity = ref(false);
const loadingDistrito = ref(false);
const frmDatos = useTemplateRef("frmDatos");
const frmAcceso = useTemplateRef("frmAcceso");
// Not bound to the template.
const frmSucursal = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);

const activo = computed(() => userStore.model.status == 1);
const subtitulo = computed(
  () => userStore.positions.map((rol) => rol.name).join(" · ") || "Completa los datos y asígnale un rol",
);
const volverAlListado = () => router.push({ name: "listUser" });

onBeforeMount(() => {
  userStore.model = {
    id: "",
    id_entitie: "",
    id_pais: "",
    id_city: "",
    id_state: "",
    id_town: "",
    users: "",
    id_document: "",
    document: "",
    id_sex: "",
    status: "1",
    departamento: "1",
    names: "",
    surname: "",
    second_surname: "",
    socialprincipal: "",
    socialsecundary: "",
    phone: "",
    address: "",
    birthday: "",
    email: "",
    email_corporativo: "",
  };
  userStore.sucursales = [];
  userStore.positions = [];
});

onMounted(async () => {
  appStore.spiner = true;
  await Promise.all([
    appStore._getDocumentsPais(),
    appStore._getPais(),
    appStore._getSex(),
    rolesStore.fetchRoleOptions(),
    securitysStore.CargarBranch(),
  ]);
  appStore.spiner = false;
  frmDatos.value!.resetValidation();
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function agregarSucursal() {
  errSucursal.value = "";
  if ((await frmSucursal.value!.validate()).valid) {
    if (userStore.sucursales.some((v) => v.id == (itemSucursal.value as SucursalSesion).id)) {
      errSucursal.value = "La sucursal ya se encuentra asignada.";
    } else {
      userStore.sucursales.push(itemSucursal.value as SucursalSesion);
    }
  }
}
// se revisa aquí (no con rules, para que el combo vacío no frene el Guardar)
function agregarPosicion() {
  errPosition.value = "";
  if (!itemPositon.value) {
    errPosition.value = "Elige un rol";
    return;
  }
  const selected = itemPositon.value as RoleOption;
  if (userStore.positions.some((v) => v.id == selected.id)) {
    errPosition.value = "Este rol ya está asignado al usuario.";
    return;
  }
  userStore.positions.push(selected);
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

function eliminarPosicion(index: number) {
  userStore.positions.splice(index, 1);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function eliminarSucursal(index: number) {
  userStore.sucursales.splice(index, 1);
}
async function continuar() {
  tab.value = (await frmDatos.value!.validate()).valid ? "acceso" : "personal";
}
async function guardarUsuario() {
  if ((await frmDatos.value!.validate()).valid) {
    if (!(await frmAcceso.value!.validate()).valid) return false;
    if (userStore.positions.length == 0) {
      errPosition.value = "Es necesario asignar al menos un rol al usuario.";
      return false;
    }
    // if (this.$store.state.user.sucursales.length == 0) {
    //   this.errSucursal =
    //     "Es necesario asignar al menos una Sucursal, al usuario";
    //   this.tab = "sucursal";
    //   return false;
    // }
    appStore.spiner = true;
    await userStore.setUsers();
    appStore.spiner = false;
  } else {
    tab.value = "personal";
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const vNoSpaces = (el: HTMLElement) => {
  el.addEventListener("input", (event) => {
    const target = event.target as HTMLInputElement;
    const value = target.value;
    const hasSpaces = /\s/.test(value);
    if (hasSpaces) {
      target.value = value.slice(0, -1); // Elimina el último carácter (el espacio)
    }
  });
};
</script>

<template>
  <FichaUsuario
    v-model:tab="tab"
    titulo="Nuevo usuario"
    :nombres="userStore.model.names"
    :apellido-paterno="userStore.model.surname"
    :apellido-materno="userStore.model.second_surname"
    sin-nombre="Nuevo usuario"
    :subtitulo="subtitulo"
    :activo="activo"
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
        v-if="tab === 'acceso'"
        class="us__btn us__btn--verde"
        prepend-icon="mdi-content-save"
        @click="guardarUsuario()"
      >
        Guardar
      </v-btn>
      <v-btn
        v-else
        class="us__btn us__btn--verde"
        append-icon="mdi-arrow-right"
        @click="continuar()"
      >
        Siguiente
      </v-btn>
    </template>

    <template #personal>
      <v-form
        ref="frmDatos"
        @submit.prevent
      >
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
              @update:model-value="validarDocument()"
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
              @blur="validarDocument()"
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
            >Apellido materno (*)</label>
            <v-text-field
              id="us-second_surname"
              v-model="userStore.model.second_surname"
              :rules="[requerido]"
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
              :model-value="userStore.model.birthday || null"
              label=""
              placeholder="dd/mm/aaaa"
              prepend-inner-icon="mdi-calendar-blank-outline"
              hide-details="auto"
              :outlined="true"
              density="compact"
              clearable
              @update:model-value="userStore.model.birthday = $event ?? ''"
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
              :rules="[requerido, (v) => /^[0-9]+$/.test(v) || 'Ingrese solo números']"
              placeholder="Ingrese teléfono"
              v-bind="CAMPO"
            />
          </div>
          <div class="us__c2">
            <label
              class="us__label"
              for="us-email"
            >Correo personal (*)</label>
            <v-text-field
              id="us-email"
              v-model="userStore.model.email"
              :rules="[requerido, (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'Debe ser un correo valido']"
              placeholder="nombre@correo.com"
              :error-messages="errEmail"
              v-bind="CAMPO"
              @blur="validarEmail()"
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
              Va en copia oculta (CCO) del Aviso de llegada que envía este usuario. Si lo dejas vacío, se usa el correo personal.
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
            >Estado (Región)</label>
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
            >Ciudad</label>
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
            >Distrito</label>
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
      </v-form>
    </template>

    <template #acceso>
      <v-form
        ref="frmAcceso"
        @submit.prevent
      >
        <section
          id="us-roles"
          class="us__seccion"
        >
          <h3 class="us__subtitulo">
            Asignar un rol
          </h3>
          <div class="us__agregar">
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
              {{ userStore.positions.length > 1 ? "Roles asignados" : "Rol asignado" }}
            </h4>
            <div class="us__chips">
              <v-chip
                v-for="(rol, index) in userStore.positions"
                :key="rol.id"
                class="us__chip"
                variant="flat"
                closable
                :close-label="`Quitar ${rol.name}`"
                @click:close="eliminarPosicion(index)"
              >
                {{ rol.name }}
              </v-chip>
              <span
                v-if="!userStore.positions.length"
                class="us__vacio"
              >
                El usuario aún no tiene roles. Elige uno y pulsa Asignar rol.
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
              value="1"
            />
            <v-radio
              label="Operativo"
              value="2"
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
                for="us-clave"
              >Clave (*)</label>
              <v-text-field
                id="us-clave"
                v-model="userStore.model.clave"
                :type="verClave ? 'text' : 'password'"
                :append-inner-icon="!verClave ? 'mdi-eye' : 'mdi-eye-off'"
                :rules="passwordRules"
                placeholder="Mínimo 8 caracteres"
                autocomplete="new-password"
                v-bind="CAMPO"
                @click:append-inner="verClave = !verClave"
              />
            </div>
            <div class="us__c3">
              <label
                class="us__label"
                for="us-confirmclave"
              >Confirmar clave (*)</label>
              <v-text-field
                id="us-confirmclave"
                v-model="userStore.model.confirmclave"
                :type="confirverClave ? 'text' : 'password'"
                :append-inner-icon="!confirverClave ? 'mdi-eye' : 'mdi-eye-off'"
                :rules="[matchesPassword(() => userStore.model.clave)]"
                placeholder="Repite la clave"
                autocomplete="new-password"
                v-bind="CAMPO"
                @click:append-inner="confirverClave = !confirverClave"
              />
            </div>
            <div class="us__c3">
              <label class="us__label">Estado de la cuenta</label>
              <v-switch
                v-model="userStore.model.status"
                :label="activo ? 'Activo' : 'Inactivo'"
                :value-comparator="(value, checked) => Boolean(value) === checked"
                color="teal"
                density="compact"
                inset
                hide-details
              />
            </div>
          </div>
        </section>
      </v-form>
    </template>
  </FichaUsuario>
</template>
