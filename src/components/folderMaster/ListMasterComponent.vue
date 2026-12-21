<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import axios from "@/api/http";
import moment from "moment";
import Swal from "sweetalert2";
import GuardarUrlMaster from "../comun/GuardarUrlMaster.vue";
import FormatFecha from "../comun/FormatFecha.vue";
import MasterDateHistory from "./MasterDateHistory.vue";
import ComentarioDialog, { type NuevoComentario } from "@/components/comun/ComentarioDialog.vue";
import { useMasterusuariosStore } from "@/stores/masterusuarios";
import { usePricingStore } from "@/stores/pricing";
import { useMastersStore } from "@/stores/masters";
import { filtroExpedientesVacio, filtrosActivos } from "../filtros/filtroExpedientes";
import { usePermissions } from "@/composables/usePermissions";
import type { RegistroConUrlCarpeta } from "@/types/archivos";
import type { CotizacionListado } from "@/types/cotizacion";
import type { MasterListado } from "@/types/operacionesMaster";
import {
  isEtaBeforeEtd,
  isMasterClosed,
  masterRowClass,
} from "@/utils/masters";
import { hasFailed, request } from "@/utils/request";
import {
  askAdminCredentials,
  withAuthorization,
  PERMISOS_AUTORIZA,
} from "@/utils/adminCredentials";
import { sessionBranchId } from "@/utils/sesion";

const appStore = useAppStore();
const appRouter = useRouter();
const pricingStore = usePricingStore();
const mastersStore = useMastersStore();
const masterusuariosStore = useMasterusuariosStore();
const { can } = usePermissions();
const itemsMasterList = computed(() => appStore.itemsMasterList);
const itemsModality = computed(() => appStore.itemsModality);
const frmQuote = useTemplateRef("frmQuote");

// leyenda de colores de las filas (mismos del Reporte Control de File; la fecha es disponibilidad en
// importación y ETD en exportación)
const LEYENDA = [
  { clase: "llego", texto: "Cargas Llegadas" },
  { clase: "llegar", texto: "Cargas a 5 días de llegar" },
  { clase: "vencido", texto: "Llegó y sigue abierto" },
  { clase: "transito", texto: "Falta más de 5 días" },
  { clase: "otro", texto: "Sin sentido Imp./Exp." },
  { clase: "anulado", texto: "Anulado" },
];
const loading = ref(false);
const dialogUrl = ref(false);
const url_folderonedrive = ref("");
const masterEditar = ref<RegistroConUrlCarpeta>({});
const exp = ref<MasterListado>({} as MasterListado);
const dialogFecha = ref(false);
const dialogEscogerCotizacion = ref(false);
const id_quote = ref("");
const search = ref("");
const expanded = ref<string[]>([]);
const loadingDataTable = ref(false);
const headers = [
  // { title: "Canal", key: "canal" },
  { title: "Codigo", key: "code_master", align: "start" },
  { title: "BL Master", key: "nro_mbl", align: "start" },
  { title: "Sentido", key: "namemodality" },
  { title: "Incoterms", key: "nameincoterm" },
  { title: "Origen", key: "nameportbegin" },
  { title: "Destino", key: "nameportend" },
  { title: "Agente", key: "nameagent" },
  { title: "Consignatario del House", key: "nameconsigner" },
  { title: "Fecha ETD", key: "fecha_etd" },
  { title: "Fecha ETA", key: "fecha_eta" },
  { title: "House", key: "cantidad_houses" },
  { title: "Gestionado por", key: "gestion_usuario" },
  { title: "Acciones", key: "actions", sortable: false },
] as const;

const mastersConHouse = computed(() => {
  return (itemsMasterList.value || []) as MasterListado[];
});

// contadores de gestión: solo los abiertos operativamente (sin anulados ni cerrados); el listado ya viene con los sin gestión primero
const activos = computed(() => mastersConHouse.value.filter((m) => Number(m.status) !== 0 && !m.statuslock));
const sinGestion = computed(() => activos.value.filter((m) => !m.gestion_confirmada).length);
const conGestion = computed(() => activos.value.length - sinGestion.value);
const dosDigitos = (n: number) => String(n).padStart(2, "0");

// "Añadir comentario" desde el listado: mismo diálogo y mismo guardado que la pestaña Comentarios del máster
const comentarioDe = ref<MasterListado | null>(null);
const dialogComentario = ref(false);
const savingComentario = ref(false);
function abrirComentario(item: MasterListado) {
  comentarioDe.value = item;
  dialogComentario.value = true;
}
async function guardarComentario(nuevo: NuevoComentario) {
  const master = comentarioDe.value;
  if (!master) return;
  savingComentario.value = true;
  try {
    const saved = await mastersStore.insertComentarioMaster({
      id_master: master.id,
      id_entitie: nuevo.id_entitie ?? undefined,
      fecha: nuevo.fecha,
      comentario: nuevo.comentario,
    });
    if (!saved) return;
    dialogComentario.value = false;
    // los últimos comentarios se ven al desplegar la fila
    await appStore._getMasterList();
  } catch (error) {
    console.error(error);
    await Swal.fire({ icon: "error", text: "No pudimos guardar el comentario. Revisa tu conexión e intenta de nuevo." });
  } finally {
    savingComentario.value = false;
  }
}

// "Limpiar filtros" (siempre visible; muestra cuántos hay aplicados): deja todo en Todos y recarga la lista
const cantidadFiltros = computed(() => filtrosActivos(mastersStore.master_filtro));
const limpiandoFiltros = ref(false);
async function limpiarFiltros() {
  limpiandoFiltros.value = true;
  appStore.spiner = true;
  try {
    search.value = "";
    Object.assign(mastersStore.master_filtro, filtroExpedientesVacio(), { nombres: undefined, pagina: 1 });
    await mastersStore._getTotalMasterList();
    await appStore._getMasterList();
  } finally {
    appStore.spiner = false;
    limpiandoFiltros.value = false;
  }
}

async function cerrarDialog() {
  dialogUrl.value = false;
  appStore.spiner = true;
  await appStore._getMasterList();
  appStore.spiner = false;
}
function irControlGastos(id: number) {
  appRouter.push({
    name: "editControlGasto",
    params: {
      id: id,
      id_branch: sessionBranchId(),
    },
  });
}
async function reactivarMaster({
  id = null,
  activaranulado = null,
  abriroperativo = null,
  abriradministrativo = null,
}: {
  id?: number | null;
  activaranulado?: boolean | null;
  abriroperativo?: boolean | null;
  abriradministrativo?: boolean | null;
}) {
  const admin = await askAdminCredentials(
    "Para reactivar este master, escribe el usuario y la clave de un administrador.",
    PERMISOS_AUTORIZA.masterReactivar
  );
  if (!admin) return;
  appStore.spiner = true;
  const answer = await mastersStore.controlGastosReactivar({
    id: id,
    activaranulado: activaranulado,
    abriroperativo: abriroperativo,
    abriradministrativo: abriradministrativo,
    ...withAuthorization(admin),
  });
  await appStore._getMasterList();
  appStore.spiner = false;
  Swal.fire({
    icon: answer.estadoflag ? "success" : hasFailed(answer) ? "error" : "info",
    text: answer.mensaje,
  });
}
// validarUsuarioAdmin
// controlGastosReactivar
function editFechas(item: MasterListado) {
  exp.value = {
    ...item,
    fecha_eta: item.fecha_eta
      ? moment(item.fecha_eta, "DD-MM-YYYY").format("YYYY-MM-DD")
      : null,
    fecha_etd: item.fecha_etd
      ? moment(item.fecha_etd, "DD-MM-YYYY").format("YYYY-MM-DD")
      : null,
  };
  dialogFecha.value = true;
}
async function guardarFechas() {
  if (isEtaBeforeEtd(exp.value.fecha_etd, exp.value.fecha_eta)) {
    Swal.fire({
      icon: "warning",
      text: "La fecha de llegada (ETA) no puede ser anterior a la de salida (ETD). Corrige una de las dos.",
    });
    return;
  }
  loading.value = true;
  const answer = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "updateFechasMaster",
    data: {
      fecha_etd: exp.value.fecha_etd,
      fecha_eta: exp.value.fecha_eta,
      fecha_disponibilidad: exp.value.fecha_disponibilidad,
      salidaflag: exp.value.salidaflag,
      llegadaflag: exp.value.llegadaflag,
      disponibilidadflag: exp.value.disponibilidadflag,
      id: exp.value.id,
    },
  });
  loading.value = false;
  Swal.fire({
    icon: answer.estadoflag ? "success" : hasFailed(answer) ? "error" : "info",
    text: answer.mensaje,
  });
  if (!answer.estadoflag) return;
  dialogFecha.value = false;
  await appStore._getMasterList();
}
function abrirModalSeleccionQuote() {
  Swal.fire({
    icon: "question",
    title: "Puede crear una expediente de dos formas.",
    html: "<p>1. Aprobando una cotización</p> <p>2. Realizando un expediente desde cero</p>",
    showConfirmButton: true,
    confirmButtonText: "Escoger una Cotización",
    showDenyButton: true,
    denyButtonText: "Crear un expediente desde cero",
    showCancelButton: true,
    cancelButtonText: "Cancelar",
    showCloseButton: true,
    allowOutsideClick: false,
  }).then((res) => {
    if (res.isDenied) {
      appRouter.push({ name: "controlMaster" });
    }
    if (res.isConfirmed) {
      dialogEscogerCotizacion.value = true;
    }
  });
}
function _lockMaster(id: number) {
  Swal.fire({
    title: "Esta seguro de cerrar el expediente operativamente?",
    text: "Una vez cerrado, tendra que solicitar permiso para poder abrir",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#3085d6",
    cancelButtonColor: "#d33",
    confirmButtonText: "Si, Cerrar",
    cancelButtonText: "Cancelar",
  }).then((result) => {
    if (result.isConfirmed) {
      const config = {
        method: "post",
        url: import.meta.env.VITE_URL_MAIN + "lockMaster/" + id,
        headers: {
          "Content-Type": "application/json",
        },
      };

      axios(config)
        .then(async function (response) {
          sessionStorage.setItem("auth-token", response.data.token);

          if (response.data.estadoflag) {
            Swal.fire("Cerrado!", "Expediente cerrado", "success");
            await appStore._getMasterList();
          } else {
            Swal.fire({
              icon: response.data.status == "401" ? "error" : "info",
              text: response.data.mensaje,
              allowOutsideClick: false,
              allowEscapeKey: false,
              allowEnterKey: false,
            }).then((resSwal) => {
              if (resSwal.isConfirmed && response.data.status == "401") {
                // @ts-expect-error router is not defined in this scope
                router.push({ name: "Login" });
                setTimeout(() => {
                  window.location.reload();
                }, 10);
              }
            });
          }
        })
        .catch(function (error) {
          console.error(error);
        });
    }
  });
}
function _nullMaster(id: number) {
  Swal.fire({
    title: "Esta seguro de anular el expediente?",
    text: "Una vez anulado, tendra que solicitar permiso para poder aperturarlo de nuevo",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#3085d6",
    cancelButtonColor: "#d33",
    confirmButtonText: "Si, anular",
    cancelButtonText: "Cancelar",
  }).then((result) => {
    if (result.isConfirmed) {
      const config = {
        method: "post",
        url: import.meta.env.VITE_URL_MAIN + "nullMaster/" + id,
        headers: {
          "Content-Type": "application/json",
        },
        data: {
          status: 0,
        },
      };
      axios(config)
        .then(async function (response) {
          sessionStorage.setItem("auth-token", response.data.token);

          if (response.data.estadoflag) {
            Swal.fire("Anulado!", "Expediente anulado", "success");
            appStore.spiner = true;
            await appStore._getMasterList();
            appStore.spiner = false;
          } else {
            Swal.fire({
              icon: response.data.status == "401" ? "error" : "info",
              text: response.data.mensaje,
              allowOutsideClick: false,
              allowEscapeKey: false,
              allowEnterKey: false,
            }).then((resSwal) => {
              if (resSwal.isConfirmed && response.data.status == "401") {
                // @ts-expect-error router is not defined in this scope
                router.push({ name: "Login" });
                setTimeout(() => {
                  window.location.reload();
                }, 10);
              }
            });
          }
        })
        .catch(function (error) {
          console.error(error);
        });
    }
  });
}
function _lockMasterAdm(id: number) {
  Swal.fire({
    title: "Esta seguro de cerrar el expediente administrativamente?",
    text: "Una vez cerrado, tendra que solicitar permiso para poder abrir",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#3085d6",
    cancelButtonColor: "#d33",
    confirmButtonText: "Si, Cerrar",
    cancelButtonText: "Cancelar",
  }).then((result) => {
    if (result.isConfirmed) {
      const config = {
        method: "post",
        url: import.meta.env.VITE_URL_MAIN + "lockMasterAdm/" + id,
        headers: {
          "Content-Type": "application/json",
        },
      };
      axios(config)
        .then(async function (response) {
          sessionStorage.setItem("auth-token", response.data.token);

          if (response.data.estadoflag) {
            Swal.fire("Cerrado!", "Expediente cerrado", "success");
            await appStore._getMasterList();
          } else {
            Swal.fire({
              icon: response.data.status == "401" ? "error" : "info",
              text: response.data.mensaje,
              allowOutsideClick: false,
              allowEscapeKey: false,
              allowEnterKey: false,
            }).then((resSwal) => {
              if (resSwal.isConfirmed && response.data.status == "401") {
                // @ts-expect-error router is not defined in this scope
                router.push({ name: "Login" });
                setTimeout(() => {
                  window.location.reload();
                }, 10);
              }
            });
          }
        })
        .catch(function (error) {
          console.error(error);
        });
    }
  });
}
function editMaster(id: number) {
  appRouter.push("/home/folderMaster/control/editar/" + id);
}
function viewMaster(id: number) {
  appRouter.push("/home/folderMaster/control/ver/" + id);
}
function abrirCaperta(item: MasterListado) {
  console.log("item:", item);
  masterEditar.value = { ...item };
  url_folderonedrive.value = "";
  dialogUrl.value = true;
  // window.open(url, "_blank");
}
function redirectHouse(id: number) {
  appRouter.push({
    name: "controlHouseEditar",
    params: {
      id: id,
    },
  });
}
function redirectHouseVer(id: number) {
  appRouter.push({
    name: "controlHouseVer",
    params: {
      id: id,
    },
  });
}
async function redireccionarQuote() {
  if ((await frmQuote.value!.validate()).valid) {
    appRouter.push({
      name: "verQuote",
      params: {
        id: id_quote.value,
      },
    });
  }
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function isImportacion(id: number) {
  let val = false;

  const name =
    itemsModality.value.filter((v: { id: number }) => v.id == id).length > 0
      ? itemsModality.value.filter((v: { id: number }) => v.id == id)[0]!.name
      : "";

  if (name == "Importación") {
    val = true;
  }

  return val;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function isExportacion(id: number) {
  let val = false;

  const name =
    itemsModality.value.filter((v: { id: number }) => v.id == id).length > 0
      ? itemsModality.value.filter((v: { id: number }) => v.id == id)[0]!.name
      : "";

  if (name == "Exportación") {
    val = true;
  }

  return val;
}
// obtenerAgente({ id_modality = "", nameagent = "", nameconsigner = "" }) {
//   return this.isImportacion(id_modality)
//     ? nameagent
//     : this.isExportacion(id_modality)
//     ? nameconsigner
//     : "";
// },

onMounted(async () => {
  appStore.drawer = false;
  appStore.spiner = true;
  await appStore._getMasterList();
  appStore.spiner = false;
  await Promise.all([
    pricingStore.getModulesEntities(),
    pricingStore.getQuoteNoAsignadoHouse(),
    masterusuariosStore.cargarMasterDetalleCanal(),
    appStore._getModality(),
    appStore._getProveedor(),
    appStore._getShipment(),
  ]);
});
</script>

<template>
  <v-container fluid>
    <v-dialog
      v-model="dialogEscogerCotizacion"
      scrollable
      persistent
      max-width="20%"
      transition="dialog-transition"
    >
      <v-card>
        <v-card-title class="text-headline-medium bg-grey-lighten-2">
          Escoger la cotización para redireccionar:
        </v-card-title>
        <v-card-text>
          <v-form ref="frmQuote">
            <v-autocomplete
              :items="
                pricingStore.listQuotes.filter((v: CotizacionListado & { porasignar?: boolean }) => !!v.porasignar)
              "
              v-model="id_quote"
              item-title="code"
              item-value="id"
              :rules="[(v) => !!v || 'Dato Requerido.']"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-btn
            color="success"
            @click="redireccionarQuote()"
          >
            REDIRECCIONAR
          </v-btn>
          <v-btn
            color="red"
            @click="dialogEscogerCotizacion = !dialogEscogerCotizacion"
          >
            CANCELAR
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-card
      elevation="0"
      class="master-list"
    >
      <div class="master-list__toolbar">
        <v-text-field
          v-model="search"
          prepend-inner-icon="mdi-magnify"
          placeholder="Buscar"
          aria-label="Buscar"
          hide-details
          variant="solo-filled"
          flat
          density="compact"
          class="master-list__search"
        />
        <v-btn
          color="#1e88e5"
          variant="flat"
          class="master-list__btn"
          @click="
            mastersStore.master_filtrarData = !mastersStore.master_filtrarData
          "
        >
          FILTRAR
        </v-btn>
        <v-btn
          color="#1e88e5"
          variant="outlined"
          class="master-list__btn"
          prepend-icon="mdi-filter-remove-outline"
          :loading="limpiandoFiltros"
          @click="limpiarFiltros()"
        >
          LIMPIAR FILTROS{{ cantidadFiltros ? ` (${cantidadFiltros})` : "" }}
        </v-btn>
        <v-btn
          v-if="can('listMaster', 'NUEVO')"
          color="#43a047"
          variant="flat"
          class="master-list__btn"
          @click="abrirModalSeleccionQuote()"
        >
          NUEVO EXPEDIENTE
        </v-btn>
        <v-spacer />
        <!-- mismos colores que el Reporte Control de File -->
        <div class="master-list__legend">
          <span
            v-for="l in LEYENDA"
            :key="l.clase"
            class="master-list__legend-item"
          >
            <span :class="['master-list__legend-dot', `master-list__legend-dot--${l.clase}`]" />
            {{ l.texto }}
          </span>
        </div>
      </div>

      <!--<v-container v-if="!$store.state.dataMaster" style="height: 400px">
        <v-row class="fill-height" align-content="center" justify="center">
          <v-col class="text-body-large text-center" cols="12">
            Cargando informacíon
          </v-col>
          <v-col cols="6">
            <v-progress-linear
              color="deep-purple-accent-4"
              indeterminate
              rounded
              height="6"
            ></v-progress-linear>
          </v-col>
        </v-row>
      </v-container>-->

      <div class="mg-resumen">
        <div
          class="mg-tarjeta mg-tarjeta--sin"
          role="status"
        >
          <span class="mg-tarjeta__icono"><v-icon size="40">mdi-alert</v-icon></span>
          <span class="mg-tarjeta__sep" />
          <span class="mg-tarjeta__texto">
            <strong>¡Embarques abiertos sin gestión confirmada!</strong>
            <small>Requieren atención inmediata</small>
          </span>
          <span class="mg-tarjeta__numero">{{ dosDigitos(sinGestion) }}</span>
        </div>
        <div
          class="mg-tarjeta mg-tarjeta--con"
          role="status"
        >
          <span class="mg-tarjeta__icono"><v-icon size="30">mdi-check-bold</v-icon></span>
          <span class="mg-tarjeta__sep" />
          <span class="mg-tarjeta__texto">
            <strong>Embarques abiertos con gestión confirmada</strong>
          </span>
          <span class="mg-tarjeta__numero">{{ dosDigitos(conGestion) }}</span>
        </div>
      </div>

      <v-data-table
        :headers="headers"
        :items="mastersConHouse"
        :search="search"
        :row-props="({ item }) => ({ class: masterRowClass(item) })"
        expand-on-click
        v-model:expanded="expanded"
        item-value="id"
        :loading="loadingDataTable"
        disable-sort
        density="compact"
        class="master-list__table"
      >
        <template #expanded-row="{ columns, item }">
          <tr>
            <!-- list_houses -->
            <td
              :colspan="columns.length"
              class="px-3"
              v-if="
                (item.list_comentarios.length > 0 ||
                  item.list_houses.length > 0) &&
                  item.status != 0
              "
            >
              <v-table v-if="item.list_comentarios.length > 0">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Ejecutivo</th>
                    <th>Comentario</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(i, index) in item.list_comentarios"
                    :key="index"
                    class="bg-comentarios"
                  >
                    <td class="bg-comentarios">
                      {{ i.fecha }}
                    </td>
                    <td class="bg-comentarios">
                      {{ i.ejecutivo }}
                    </td>
                    <td class="bg-comentarios">
                      {{ i.comentario }}
                    </td>
                  </tr>
                </tbody>
              </v-table>

              <v-table v-if="item.list_houses.length > 0">
                <thead>
                  <tr>
                    <th>Acción</th>
                    <th>Code House</th>
                    <th>Cliente</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(i, index) in item.list_houses"
                    :key="index"
                    style="background: #e0f2f1"
                  >
                    <td>
                      <v-btn
                        variant="text"
                        icon
                        color="primary"
                        @click="redirectHouseVer(i.id_house)"
                      >
                        <v-icon class="mx-1">
                          mdi-eye
                        </v-icon>
                      </v-btn>
                      <v-btn
                        variant="text"
                        icon
                        color="#FFD600"
                        @click="redirectHouse(i.id_house)"
                      >
                        <v-icon class="mx-1">
                          mdi-pencil
                        </v-icon>
                      </v-btn>
                    </td>
                    <td>{{ i.code_house }}</td>
                    <td>{{ i.namelong }}</td>
                  </tr>
                </tbody>
              </v-table>
            </td>
          </tr>
        </template>

        <template #[`item.canal`]="{ item }">
          <label
            v-if="item.status == 0"
            style="color: red; font-weight: 700 !important"
          >
            ANULADO
          </label>
          <v-chip
            :color="item.codigo01"
            variant="flat"
            size="small"
            class="master-list__canal"
            v-if="item.descripcion_canal && item.status == 1"
          >
            {{ item.descripcion_canal }}
          </v-chip>
        </template>
        <template #[`item.code_master`]="{ item }">
          <label
            v-if="item.status == 0"
            style="color: red; font-weight: 700 !important"
          >{{ item.code_master }}</label>
          <label
            v-if="item.status == 1"
            class="master-list__code"
          >{{
            item.code_master
          }}</label>
        </template>
        <!-- quién confirmó la gestión ("Ya lo estoy gestionando") y cuándo -->
        <template #[`item.gestion_usuario`]="{ item }">
          <span
            v-if="item.gestion_confirmada"
            class="mg-gestor"
          >
            <span class="mg-gestor__nombre">
              <v-icon
                size="16"
                color="success"
              >mdi-check-circle</v-icon>
              {{ item.gestion_usuario || "—" }}
            </span>
            <small class="mg-gestor__fecha">{{ item.gestion_fecha }}</small>
          </span>
          <span
            v-else
            class="mg-gestor mg-gestor--sin"
          >
            <v-icon size="16">mdi-alert-circle-outline</v-icon>
            Sin gestión
          </span>
        </template>
        <template #[`item.actions`]="{ item }">
          <v-menu
            location="top"
            :persistent="!true"
            v-if="item.status == 1"
          >
            <template #activator="{ props }">
              <v-btn
                variant="text"
                icon
                color="#1e88e5"
                size="small"
                aria-label="Más acciones"
                v-bind="props"
              >
                <v-icon> mdi-menu </v-icon>
              </v-btn>
            </template>

            <v-list>
              <v-list-item
                class="itemMenu"
                v-if="
                  !isMasterClosed(item) &&
                    item.status == 1 &&
                    can('listMaster', 'MODIFICAR')
                "
              >
                <v-list-item-title
                  small
                  @click="editMaster(item.id)"
                  icon
                >
                  <v-icon
                    class="mx-1"
                    color="#FFD600"
                  >
                    mdi-pencil
                  </v-icon>
                  Editar Master
                </v-list-item-title>
              </v-list-item>
              <v-list-item
                class="itemMenu"
                v-if="item.status == 1"
              >
                <v-list-item-title
                  icon
                  small
                  @click="irControlGastos(item.id)"
                >
                  <v-icon
                    class="mx-1"
                    color="#01579B"
                  >
                    mdi-truck-cargo-container
                  </v-icon>
                  Ir Control Gastos
                </v-list-item-title>
              </v-list-item>
              <template v-if="!item.statuslock && item.status == 1">
                <v-list-item
                  class="itemMenu"
                  v-if="can('listMaster', 'MODIFICAR')"
                >
                  <v-list-item-title
                    icon
                    small
                    @click="_lockMaster(item.id)"
                  >
                    <v-icon
                      class="mx-1"
                      color="#E65100"
                    >
                      mdi-lock
                    </v-icon>
                    Cerrar Expediente Operativo
                  </v-list-item-title>
                </v-list-item>
              </template>
              <v-list-item
                class="itemMenu"
                v-else
              >
                <v-list-item-title
                  icon
                  small
                  @click="
                    reactivarMaster({
                      id: item.id,
                      abriroperativo: true,
                    })
                  "
                >
                  <v-icon
                    class="mx-1"
                    color="#E65100"
                  >
                    mdi-lock-open-alert
                  </v-icon>
                  Abrir Expediente Operativo
                </v-list-item-title>
              </v-list-item>
              <template v-if="!item.statuslockadm && item.status == 1">
                <v-list-item
                  class="itemMenu"
                  v-if="can('listMaster', 'MODIFICAR')"
                >
                  <v-list-item-title
                    icon
                    @click="_lockMasterAdm(item.id)"
                    small
                  >
                    <v-icon
                      class="mx-1"
                      color="#E65100"
                    >
                      mdi-lock
                    </v-icon>Cerrar Expediente Administrativo
                  </v-list-item-title>
                </v-list-item>
              </template>
              <v-list-item
                class="itemMenu"
                v-else
              >
                <v-list-item-title
                  icon
                  @click="
                    reactivarMaster({
                      id: item.id,
                      abriradministrativo: true,
                    })
                  "
                  small
                >
                  <v-icon
                    class="mx-1"
                    color="#E65100"
                  >
                    mdi-lock-open-alert
                  </v-icon>
                  Abrir Expediente Administrativo
                </v-list-item-title>
              </v-list-item>
              <v-list-item
                class="itemMenu"
                v-if="item.status == 1"
              >
                <v-list-item-title
                  icon
                  small
                  @click="abrirCaperta(item)"
                >
                  <v-icon
                    class="mx-1"
                    color="#FFD600"
                  >
                    mdi-folder
                  </v-icon>Abrir Carpeta
                </v-list-item-title>
              </v-list-item>

              <v-list-item
                class="itemMenu"
                v-if="item.status == 1 && can('listMaster', 'ELIMINAR')"
              >
                <v-list-item-title
                  icon
                  small
                  @click="_nullMaster(item.id)"
                >
                  <v-icon
                    class="mx-1"
                    color="#D50000"
                  >
                    mdi-cancel
                  </v-icon>
                  Anular
                </v-list-item-title>
              </v-list-item>

              <!-- <v-list-item class="itemMenu" v-if="item.status == 1">
                <v-list-item-title
                  icon
                  fab|
                  small
                  @click="deleteMaster(item.id)"
                >
                  <v-icon class="mx-1" color="#D50000">mdi-trash-can</v-icon>
                  Eliminar Master
                </v-list-item-title>
              </v-list-item> -->
            </v-list>
          </v-menu>
          <!-- <label
            v-if="item.status == 0"
            style="color: red; font-weight: 700 !important"
          >
            ANULADO
          </label> -->
          <v-btn
            color="red"
            v-if="item.status == 0"
            @click="
              reactivarMaster({
                id: item.id,
                activaranulado: true,
              })
            "
          >
            <v-icon class="mx-1">
              mdi-delete-empty
            </v-icon>Activar
          </v-btn>
          <v-tooltip location="top">
            <template #activator="{ props }">
              <v-btn
                variant="text"
                v-if="
                  !isMasterClosed(item) &&
                    item.status == 1 &&
                    can('listMaster', 'MODIFICAR')
                "
                color="#fb8c00"
                size="small"
                icon
                aria-label="Editar fechas"
                v-bind="props"
                @click="editFechas(item)"
              >
                <v-icon> mdi-calendar-edit </v-icon>
              </v-btn>
            </template>
            <span>Editar Fechas</span>
          </v-tooltip>
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                v-if="!item.statuslock && item.status == 1"
                color="#212121"
                small
                @click="editMaster(item.id)"
                icon
                fab
                v-on="on"
                v-bind="attrs"
              >
                <v-icon class="mx-1">mdi-pencil</v-icon>
              </v-btn>
            </template>
            <span>Editar Master</span>
          </v-tooltip> -->
          <v-tooltip location="top">
            <template #activator="{ props }">
              <v-btn
                variant="text"
                icon
                v-bind="props"
                v-if="item.status == 1"
                color="#1e88e5"
                size="small"
                aria-label="Ver master"
                @click="viewMaster(item.id)"
              >
                <v-icon> mdi-eye-outline </v-icon>
              </v-btn>
            </template>
            <span>Ver Master</span>
          </v-tooltip>
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="item.status == 1"
                color="#212121"
                small
                @click="irControlGastos(item.id)"
              >
                <v-icon class="mx-1">mdi-truck-cargo-container</v-icon>
              </v-btn>
            </template>
            <span>Ir Control Gastos</span>
          </v-tooltip> -->
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="!item.statuslock && item.status == 1"
                @click="_lockMaster(item.id)"
                color="#212121"
                small
              >
                <v-icon class="mx-1">mdi-lock</v-icon>
              </v-btn>
            </template>
            <span>Cerrar Expediente Operativo</span>
          </v-tooltip> -->
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="!item.statuslockadm && item.status == 1"
                @click="_lockMasterAdm(item.id)"
                color="#212121"
                small
              >
                <v-icon class="mx-1">mdi-lock</v-icon>

              </v-btn>
            </template>
            <span>Cerrar Expediente Administrativo</span>
          </v-tooltip> -->
          <v-tooltip location="top">
            <template #activator="{ props }">
              <v-btn
                variant="text"
                v-if="item.status == 1"
                icon
                v-bind="props"
                @click="abrirCaperta(item)"
                color="#f6b21b"
                size="small"
                aria-label="Abrir carpeta"
              >
                <v-icon> mdi-folder </v-icon>
              </v-btn>
            </template>
            <span>Abrir Carpeta</span>
          </v-tooltip>
          <v-tooltip location="top">
            <template #activator="{ props }">
              <v-btn
                v-if="item.status == 1 && can('listMaster', 'MODIFICAR')"
                variant="text"
                icon
                v-bind="props"
                color="#1e88e5"
                size="small"
                aria-label="Añadir comentario"
                @click="abrirComentario(item)"
              >
                <v-icon> mdi-comment-plus-outline </v-icon>
              </v-btn>
            </template>
            <span>Añadir comentario</span>
          </v-tooltip>
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">

              <v-btn
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="item.status == 1"
                @click="abrirModalNotaMaster(item)"
                color="#212121"
                small
              >
                <v-icon class="mx-1">mdi-comment-alert-outline</v-icon>

              </v-btn>
            </template>
            <span>Añadir Estado/ Comentario</span>
          </v-tooltip> -->
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                @click="_nullMaster(item.id)"
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="item.status == 1"
                color="#212121"
                small
              >
                <v-icon class="mx-1">mdi-cancel</v-icon>
              </v-btn>
            </template>
            <span>Anular</span>
          </v-tooltip> -->
          <!-- <v-tooltip top>
            <template v-slot:activator="{ on, attrs }">
              <v-btn
                @click="deleteMaster(item.id)"
                icon
                fab
                v-on="on"
                v-bind="attrs"
                v-if="item.status == 1"
                color="#212121"
                small
              >
                <v-icon class="mx-1">mdi-trash-can</v-icon>

              </v-btn>
            </template>
            <span>Editar Master</span>
          </v-tooltip> -->
        </template>
      </v-data-table>
    </v-card>
    <v-dialog
      v-model="dialogFecha"
      width="45%"
    >
      <v-card>
        <v-card-title primary-title>
          {{ exp.code_master }} - Editar Fechas
        </v-card-title>
        <v-card-text>
          <v-row>
            <v-col cols="7">
              <FormatFecha
                label="Fecha ETD"
                id="filtroDesde"
                v-model="exp.fecha_etd"
              />
              <MasterDateHistory
                :master-id="exp.id"
                campo="fecha_etd"
                title="Salida (ETD)"
                column="ETD"
              />
            </v-col>
            <v-col cols="5">
              <v-checkbox
                label="Salida Confirmada"
                v-model="exp.salidaflag"
              />
            </v-col>

            <v-col cols="7">
              <FormatFecha
                label="Fecha ETA"
                id="filtroDesde"
                v-model="exp.fecha_eta"
              />
              <MasterDateHistory
                :master-id="exp.id"
                campo="fecha_eta"
                title="Llegada (ETA)"
                column="ETA"
              />
            </v-col>
            <v-col cols="5">
              <v-checkbox
                label="Llegada Confirmada"
                v-model="exp.llegadaflag"
              />
            </v-col>

            <v-col cols="7">
              <FormatFecha
                label="Disponibilidad Confirmada"
                id="filtroDesde"
                v-model="exp.fecha_disponibilidad"
              />
              <MasterDateHistory
                :master-id="exp.id"
                campo="fecha_disponibilidad"
                title="Fecha de Disponibilidad"
                column="Disponibilidad"
              />
            </v-col>
            <v-col cols="5">
              <v-checkbox
                label="Confirmación Disponibilidad"
                v-model="exp.disponibilidadflag"
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions class="justify-end">
          <v-btn
            size="small"
            color="success"
            :loading="loading"
            @click="guardarFechas"
          >
            Guardar
          </v-btn>
          <v-btn
            size="small"
            color="error"
            :loading="loading"
            @click="dialogFecha = false"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <GuardarUrlMaster
      :dialog-url="dialogUrl"
      :master-editar="masterEditar"
      :editable="can('listMaster', 'MODIFICAR')"
      @cerrar="cerrarDialog"
    />
    <ComentarioDialog
      v-model="dialogComentario"
      :saving="savingComentario"
      :subtitle="`Expediente máster ${comentarioDe?.code_master ?? ''}. Se ve también en la pestaña Comentarios del máster.`"
      @save="guardarComentario"
    />
  </v-container>
</template>

<style lang="scss" scoped>
.master-list {
  border: 1px solid #e3e8ef;
  border-radius: 8px;
}
.master-list__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
}
.master-list__search {
  flex: 0 1 520px;
  min-width: 220px;
}
.master-list__search :deep(.v-field) {
  border-radius: 6px;
  background: #f1f3f6;
  border: 1px solid #d5dbe3;
  font-size: 13px;
}
.master-list__btn {
  border-radius: 4px;
  font-weight: 700;
  letter-spacing: 0.5px;
}
.master-list__legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 14px;
  max-width: 560px;
  font-size: 12px;
  color: #4b5563;
}
.master-list__legend-item .master-list__legend-dot {
  margin-left: 0;
}
.master-list__legend-dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-left: 8px;
  border-radius: 50%;
}
.master-list__legend-dot--llego {
  background: #00ea80;
}
.master-list__legend-dot--llegar {
  background: #fddd0c;
}
.master-list__legend-dot--vencido {
  background: #f8bbd0;
}
.master-list__legend-dot--transito {
  background: #cfd8dc;
}
.master-list__legend-dot--otro {
  background: #e1bee7;
}
.master-list__legend-dot--anulado {
  background: #ffd9d9;
  border: 1px solid #b71c1c;
}
.master-list__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.master-list__table :deep(thead th) {
  background: #eef2f7 !important;
  color: #111827 !important;
  font-size: 12px;
  font-weight: 700 !important;
  line-height: 1.2;
  vertical-align: middle;
}
.master-list__table :deep(tbody td) {
  font-size: 12px;
  color: #1f2937;
  border-bottom: 1px solid #e5e9f0 !important;
}
.master-list__table :deep(.v-data-table-footer) {
  font-size: 13px;
  padding: 8px 16px;
}
.master-list__code {
  color: #111827;
  font-weight: 600;
}
.master-list__canal {
  min-width: 72px;
  justify-content: center;
  border-radius: 999px;
  font-weight: 700;
  text-transform: uppercase;
  color: #fff !important;
}

.itemMenu {
  cursor: pointer;
}
.itemMenu:hover {
  background: #eeeeee;
}

/* colores de fila: el <tr> lo pinta Vuetify por dentro, por eso van con :deep (si no, el scoped no los alcanza) */
/* colores del Reporte Control de File: ya llegó y sigue abierto, falta más, ni importación ni exportación */
.master-list__table :deep(tr.rowVencido) > td {
  background: #f8bbd0 !important;
}
.master-list__table :deep(tr.rowTransito) > td {
  background: #cfd8dc !important;
}
.master-list__table :deep(tr.rowOtro) > td {
  background: #e1bee7 !important;
}
/* carga llegada (verde) y a 5 días de llegar (amarillo), igual que la leyenda */
.master-list__table :deep(tr.rowLlego) > td {
  background: #00ea80 !important;
}
.master-list__table :deep(tr.rowLlegar) > td {
  background: #fddd0c !important;
}

/* expediente inactivo (anulado): toda la fila en rojo */
.master-list__table :deep(tr.rowNull) > td {
  color: #b71c1c !important;
  font-weight: 600;
  background: #ffd9d9 !important;
}
.master-list__table :deep(tr.rowNull:hover) > td {
  background: #ffc9c9 !important;
}


.circle__legends {
  height: 20px;
  width: 20px;
  background: #ffd6d3;
  float: left;
  border-radius: 250px;
  margin-right: 10px;
}
.bg-comentario {
  background: #bbdefb !important;
}

.mg-gestor {
  display: inline-flex;
  flex-direction: column;
  line-height: 1.2;
}
.mg-gestor__nombre {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}
.mg-gestor__fecha {
  padding-left: 20px;
  color: #5b6577;
}
.mg-gestor--sin {
  flex-direction: row;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: #c62828;
}
.mg-resumen {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin: 4px 0 14px;
}
.mg-tarjeta {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 14px 10px 20px;
  border-radius: 16px;
}
.mg-tarjeta--sin {
  color: #c62828;
  background: linear-gradient(100deg, #fff1f1, #fde3e3);
  border: 2px solid #f3b4ae;
}
.mg-tarjeta--con {
  color: #1d7a3a;
  background: linear-gradient(100deg, #f1fbf2, #e1f5e4);
  border: 2px solid #a9dfb3;
}
.mg-tarjeta__icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.mg-tarjeta--con .mg-tarjeta__icono {
  width: 46px;
  height: 46px;
  color: #ffffff;
  background: #2e9e4f;
  border-radius: 50%;
}
.mg-tarjeta__sep {
  align-self: stretch;
  width: 2px;
  background: currentColor;
  opacity: 0.3;
}
.mg-tarjeta__texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.mg-tarjeta__texto strong {
  font-size: 18px;
  font-weight: 800;
  line-height: 1.15;
  text-transform: uppercase;
}
.mg-tarjeta__texto small {
  font-size: 14px;
  color: #1f2a44;
}
.mg-tarjeta__numero {
  min-width: 70px;
  padding: 4px 12px;
  font-size: 34px;
  font-weight: 900;
  text-align: center;
  border-radius: 12px;
}
.mg-tarjeta--sin .mg-tarjeta__numero {
  color: #ffffff;
  background: #d32f2f;
}
.mg-tarjeta--con .mg-tarjeta__numero {
  color: #0f3d1d;
  background: #c4ecca;
}
@media (max-width: 960px) {
  .mg-resumen {
    grid-template-columns: 1fr;
  }
  .mg-tarjeta__texto strong {
    font-size: 15px;
  }
  .mg-tarjeta__numero {
    font-size: 26px;
  }
}
</style>
