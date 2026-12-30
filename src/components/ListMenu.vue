<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue";
import axios from "@/api/http";
import Swal from "sweetalert2";
import type { ApiResponse } from "@/types/api";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import { useSecuritysStore } from "@/stores/securitys";
import { useSubscriptionsStore } from "@/stores/subscriptions";
import type { Incoterm } from "@/types/cotizacion";
import type { ItemMenu, SucursalSesion, UsuarioSesion } from "@/types/sesion";
import { clearSession, storedSessionRow } from "@/utils/sesion";
import { logoutSession } from "@/api/sessionRefresh";
import SesionesActivas from "@/components/comun/SesionesActivas.vue";
import MiPerfil from "@/components/comun/MiPerfil.vue";
import { QUOTE_FORM_ROUTES } from "@/components/folderAduanaQuote/aduanaQuoteRoutes";
import { chosenOptionTitle } from "@/utils/selectOptions";

const AduanaQuoteSummary = defineAsyncComponent(() => import("@/components/folderAduanaQuote/AduanaQuoteSummary.vue"));

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const pricingStore = usePricingStore();
const securitysStore = useSecuritysStore();
const subscriptionsStore = useSubscriptionsStore();

const rutasResumen = [
  "newQuote",
  "verQuote",
  "editQuote",
  "newCotizacionAduana",
  "EditarAduana",
  "VerAduana",
  "VerCotizacionCalculadora",
];
const dialogTutorial = ref(false);
const dialogSesiones = ref(false);
const mostrarFlag = ref(true);
const branch = storedSessionRow<SucursalSesion>("dataBranch") ?? ({} as SucursalSesion);
const sucursal = branch.trade_name;
const person = ref(storedSessionRow<UsuarioSesion>("dataUser") ?? ({} as UsuarioSesion));
const dialogPerfil = ref(false);

// Mi perfil guardó el nombre: se ve al instante y queda en la sesión guardada
// (también en localStorage, de donde la copian las pestañas nuevas; ver main.ts)
function alActualizarPerfil(nombrecompleto: string) {
  person.value = { ...person.value, nombrecompleto };
  for (const storage of [sessionStorage, localStorage]) {
    const dataUser = JSON.parse(storage.getItem("dataUser") ?? "null") as UsuarioSesion[] | null;
    if (dataUser?.[0]) {
      dataUser[0] = { ...dataUser[0], nombrecompleto };
      storage.setItem("dataUser", JSON.stringify(dataUser));
    }
  }
}

onMounted(() => {
  subscriptionsStore.reloadPlanAccess();
  setTimeout(() => {
    appStore.lstMenu = JSON.parse(sessionStorage.getItem("menu") as string);
  }, 10);
  // Se muestra el menú guardado al instante y se trae el vigente en segundo plano.
  securitysStore.refrescarMenu();
  cargarFavoritos();
});

const lstMenu = computed<ItemMenu[]>(() => appStore.lstMenu ?? []);

// FAVORITOS: pantallas que el usuario marcó con el corazón, guardadas por usuario y sucursal.
const FAVORITOS_URL = import.meta.env.VITE_URL_MAIN + "menu_favorites";
const favoritos = ref<number[]>([]);
const guardandoFavorito = ref<number | null>(null);
const pantallaId = (item: Pick<ItemMenu, "id">) => Number(String(item.id).replace(/^[SF]/, ""));
const esFavorito = (item: Pick<ItemMenu, "id">) => favoritos.value.includes(pantallaId(item));
const menuConFavoritos = computed<ItemMenu[]>(() => {
  const pantallas = new Map<number, ItemMenu>();
  const recorrer = (items: ItemMenu[]) =>
    items.forEach((item) => {
      if (item.route) pantallas.set(pantallaId(item), item);
      recorrer(item.children ?? []);
    });
  recorrer(lstMenu.value);
  // Solo las pantallas que el usuario aún ve en su menú; con otro id para no chocar con la original en el árbol.
  const hijos = favoritos.value
    .map((id) => pantallas.get(id))
    .filter((item): item is ItemMenu => Boolean(item))
    .map((item) => ({ ...item, id: `F${pantallaId(item)}` as unknown as number, children: undefined }));
  const favoritosMenu: ItemMenu = {
    id: "FAV" as unknown as number,
    name: "FAVORITOS",
    icon: "mdi-heart",
    children: hijos.length
      ? hijos
      : [{ id: "FAV0" as unknown as number, name: "Marca el ♥ de una pantalla para tenerla aquí", icon: "mdi-information-outline" }],
  };
  return lstMenu.value.length ? [favoritosMenu, ...lstMenu.value] : [];
});

async function cargarFavoritos() {
  try {
    const { data } = await axios<ApiResponse<number[]>>({ method: "get", url: FAVORITOS_URL });
    if (Array.isArray(data?.data)) favoritos.value = data.data.map(Number);
  } catch {
    // Sin favoritos el menú sigue funcionando igual.
  }
}

async function alternarFavorito(item: ItemMenu) {
  const id = pantallaId(item);
  if (guardandoFavorito.value === id) return;
  const favorito = !favoritos.value.includes(id);
  const anteriores = favoritos.value;
  favoritos.value = favorito ? [...anteriores, id] : anteriores.filter((f) => f !== id);
  guardandoFavorito.value = id;
  try {
    const { data } = await axios<ApiResponse>({ method: "put", url: FAVORITOS_URL, data: { id_menu: id, favorito } });
    if (!data?.estadoflag) throw new Error(data?.mensaje || "");
  } catch (error) {
    favoritos.value = anteriores;
    // Solo se muestra el mensaje del servidor; los errores de red/HTTP van con un texto claro.
    const mensaje = error instanceof Error && !/status code|Network/i.test(error.message) ? error.message : "";
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: "error",
      title: mensaje || "No se pudo guardar el favorito. Inténtalo de nuevo.",
      showConfirmButton: false,
      timer: 3500,
    });
  } finally {
    guardandoFavorito.value = null;
  }
}
const listIncoterms = computed<Incoterm[]>(() => pricingStore.listIncoterms);
const actualizarCostosFlag = computed(() => pricingStore.actualizarCostosFlag);
const isAereoPricing = computed(() => {
  const pricing = pricingStore;
  if (!pricing || !pricing.listShipment || !pricing.datosPrincipales) {
    return false;
  }

  const tipo = pricing.datosPrincipales.idtipocarga;
  const id = tipo && typeof tipo === "object" ? tipo.id : tipo;
  if (!id) return false;

  const items = pricing.listShipment || [];
  const it = items.find((v) => v.id == id);
  return it && it.code === "Aéreo";
});
const pesoCargable = computed(() => {
  const pricing = pricingStore;
  if (!pricing || !pricing.datosPrincipales) return null;

  const datos = pricing.datosPrincipales;
  const pesoReal = parseFloat(String(datos.peso || 0)); // kg
  const volumen = parseFloat(String(datos.volumen || 0)); // m³

  // Solo aplica para embarques aéreos
  if (!isAereoPricing.value) return null;

  // Si no hay datos suficientes, no mostramos nada
  if (!pesoReal && !volumen) return null;

  // Peso volumétrico aéreo estándar: volumen (m³) * 166.66 kg/m³
  const pesoVolumetrico = volumen > 0 ? volumen * 166.66 : 0;

  const chargeable = Math.max(pesoReal || 0, pesoVolumetrico || 0);
  if (!chargeable || !isFinite(chargeable)) return null;
  return parseFloat(chargeable.toFixed(2));
});
const pesoVolumetrico = computed(() => {
  const pricing = pricingStore;
  if (!pricing || !pricing.datosPrincipales) return null;

  // Solo aplica para embarques aéreos
  if (!isAereoPricing.value) return null;

  const datos = pricing.datosPrincipales;
  const volumen = parseFloat(String(datos.volumen || 0)); // m³
  if (!volumen) return null;

  const pv = volumen > 0 ? volumen * 166.66 : 0;
  if (!pv || !isFinite(pv)) return null;
  return parseFloat(pv.toFixed(2));
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function _nextView(name: string, id_role: number | string, namemodule: string) {
  appStore.dataList = false;
  appStore.menuName = namemodule;

  router.push({ name: name, params: { id_role } });
}
function cerrarSesion() {
  // Cierra la sesión persistente en el servidor (y borra la cookie de refresco) sin bloquear la salida.
  logoutSession();
  clearSession();
  securitysStore.MostrarLogin = true;
  securitysStore.MostrarSucursal = false;
  router.push({ name: "Login" });
}
function mostrarResumenPricing() {
  const ruta = route.name as string;
  // let router = ["newQuote", "verQuote", "editQuote"];

  return rutasResumen.includes(ruta);
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function mostrarVolumen() {
  return true;
}
// Worked out once per menu and plan: each item rendering would otherwise walk the whole menu on every click.
const lockedRoutes = computed(() => {
  const routesIn = (items: ItemMenu[]): string[] =>
    items.flatMap((item) => [...(item.route ? [item.route] : []), ...routesIn(item.children ?? [])]);
  return new Set(
    routesIn(lstMenu.value).filter((route) => subscriptionsStore.lockedModuleForRoute(lstMenu.value, route)),
  );
});
function isLockedItem(item: ItemMenu) {
  return Boolean(item.route && lockedRoutes.value.has(item.route));
}
function getRouteForItem(item: Pick<ItemMenu, "route">): { name?: string } {
  if (!item || !item.route || !router.hasRoute(item.route)) {
    return {};
  }
  return { name: item.route };
}
function menuItemProps(item: Pick<ItemMenu, "route">) {
  const route = getRouteForItem(item);
  return route.name ? { to: route } : {};
}

watch(actualizarCostosFlag, () => {
  setTimeout(() => {
    mostrarFlag.value = !mostrarFlag.value;
    mostrarFlag.value = !mostrarFlag.value;
  }, 100);

  // Puedes realizar acciones aquí para actualizar el resumen u otros componentes
});
</script>

<template>
  <div>
    <v-col
      cols="12"
      class="header pa-3"
    >
      <!-- {{ person. }} -->
      <v-row>
        <v-col
          cols="3"
          class="avatar"
        >
          <v-menu location="bottom">
            <template #activator="{ props }">
              <v-btn
                variant="text"
                icon
                size="x-large"
                aria-label="Cuenta"
                v-bind="props"
              >
                <v-avatar size="45">
                  <v-img
                    v-if="person.path"
                    :src="branch.logo"
                  />
                  <v-img
                    v-else
                    src="/img/png/user.png"
                  />
                </v-avatar>
              </v-btn>
            </template>
            <v-card class="cuenta">
              <div class="cuenta__head">
                <span class="cuenta__avatar">
                  <v-avatar
                    size="64"
                    color="white"
                  >
                    <v-img
                      v-if="branch.logo"
                      :src="branch.logo"
                      alt=""
                    />
                    <v-img
                      v-else
                      src="/img/png/user.png"
                      alt=""
                    />
                  </v-avatar>
                  <span
                    class="cuenta__online"
                    title="Conectado"
                  />
                </span>
                <div class="cuenta__datos">
                  <p class="cuenta__nombre">
                    {{ person.nombrecompleto }}
                  </p>
                  <p class="cuenta__rol">
                    <v-icon size="18">
                      mdi-account
                    </v-icon>
                    Usuario del Sistema
                  </p>
                </div>
              </div>

              <div class="cuenta__opciones">
                <button
                  type="button"
                  class="cuenta__opcion"
                  @click="dialogPerfil = true"
                >
                  <v-icon
                    class="cuenta__icono"
                    size="30"
                  >
                    mdi-account
                  </v-icon>
                  <span class="cuenta__texto">
                    <strong>Mi perfil</strong>
                    <small>Ver y editar tu información</small>
                  </span>
                  <v-icon class="cuenta__chevron">
                    mdi-chevron-right
                  </v-icon>
                </button>
                <button
                  type="button"
                  class="cuenta__opcion"
                  @click="dialogSesiones = true"
                >
                  <v-icon
                    class="cuenta__icono"
                    size="30"
                  >
                    mdi-monitor-dashboard
                  </v-icon>
                  <span class="cuenta__texto">
                    <strong>Sesiones activas</strong>
                    <small>Gestiona tus sesiones</small>
                  </span>
                  <v-icon class="cuenta__chevron">
                    mdi-chevron-right
                  </v-icon>
                </button>
                <button
                  type="button"
                  class="cuenta__opcion cuenta__opcion--salir"
                  @click="cerrarSesion"
                >
                  <v-icon
                    class="cuenta__icono"
                    size="30"
                  >
                    mdi-logout
                  </v-icon>
                  <span class="cuenta__texto">
                    <strong>Cerrar Sesión</strong>
                    <small>Salir del sistema</small>
                  </span>
                </button>
              </div>
            </v-card>
          </v-menu>
        </v-col>
        <v-col
          cols="9"
          class="header_datos"
        >
          <p class="my-0 sucursalName">
            {{ sucursal }}
          </p>
          <span class="person"> {{ person.nombrecompleto }}</span>
        </v-col>
      </v-row>
    </v-col>

    <v-divider />

    <!-- "single": opening a group keeps only its own path open, so the other groups of every level close.
         Registering items from their data mounts a group's children only while it is open: with the whole
         menu mounted, every click re-rendered every item. -->
    <v-treeview
      :items="menuConFavoritos"
      :item-props="menuItemProps"
      item-title="name"
      item-value="id"
      open-on-click
      open-strategy="single"
      items-registration="props"
      return-object
    >
      <!-- ÍCONOS DEL MENÚ -->
      <template #prepend="{ item, isOpen }">
        <v-icon v-if="!item.icon">
          {{ isOpen ? "mdi-folder-open" : "mdi-folder" }}
        </v-icon>
        <v-icon
          v-else
          :color="String(item.id) === 'FAV' ? 'red' : undefined"
        >
          {{ item.icon }}
        </v-icon>
      </template>

      <!-- CORAZÓN: añade o quita la pantalla de FAVORITOS -->
      <template #append="{ item }">
        <v-btn
          v-if="item.route"
          icon
          variant="text"
          size="x-small"
          :color="esFavorito(item) ? 'red' : 'grey'"
          :loading="guardandoFavorito === pantallaId(item)"
          :aria-label="esFavorito(item) ? 'Quitar de favoritos' : 'Añadir a favoritos'"
          :title="esFavorito(item) ? 'Quitar de favoritos' : 'Añadir a favoritos'"
          @click.stop.prevent="alternarFavorito(item)"
        >
          <v-icon>{{ esFavorito(item) ? "mdi-heart" : "mdi-heart-outline" }}</v-icon>
        </v-btn>
      </template>

      <!-- ENLACE NAVEGABLE DEL MENÚ -->
      <template #title="{ item }">
        <span
          v-if="item.route"
          class="treeview-label full-width-link"
        >
          {{ item.name }}
          <v-icon
            v-if="isLockedItem(item)"
            size="small"
            class="ml-1"
          >
            mdi-lock-outline
          </v-icon>
        </span>
        <span
          v-else
          class="treeview-label"
        >{{ item.name }}</span>
      </template>
    </v-treeview>

    <v-divider />
    <!-- fija para todos: solo las alertas del usuario que inició sesión -->
    <v-list-item
      :to="{ name: 'misAlertas' }"
      prepend-icon="mdi-bell-check-outline"
      title="MIS ALERTAS"
      class="mis-alertas"
    />
    <v-divider />
    <div class="">
      <v-btn
        color="blue-grey"
        class="mt-2 text-white"
        block
        @click="dialogTutorial = true"
        style="padding: 10% 0"
      >
        VER TUTORIAL <v-icon
          color="#000"
          class="mx-5"
        >
          mdi-video
        </v-icon>
      </v-btn>
    </div>
    <v-divider />

    <div
      v-if="mostrarResumenPricing() && mostrarFlag == true"
      class="mt-5"
    >
      <v-row class="datosPricing">
        <v-card class="datosPricing">
          <v-card-title
            class="custom-card-title justify-center text-white py-0 my-0 d-flex align-center flex-wrap"
          >
            <h6>DATOS DE LA COTIZACIÓN</h6>
          </v-card-title>
          <v-row>
            <v-card-text>
              <v-select
                label="Sentido"
                density="compact"
                class="my-5 px-5 text-resumen"
                :items="pricingStore.listModality"
                item-title="name"
                item-value="id"
                v-model="pricingStore.datosPrincipales.idsentido"
                readonly
              >
                <template #selection="{ internalItem }">{{ chosenOptionTitle(internalItem) }}</template>
              </v-select>

              <!-- @vue-expect-error idtipocarga holds the shipment id or, from this return-object select, the shipment row. -->
              <v-select
                label="Tipo de Embarque"
                density="compact"
                class="my-1 px-5 text-resumen"
                :items="pricingStore.listShipment"
                item-title="embarque"
                item-value="id"
                v-model="pricingStore.datosPrincipales.idtipocarga"
                readonly
                return-object
              >
                <template #selection="{ internalItem }">{{ chosenOptionTitle(internalItem) }}</template>
              </v-select>

              <v-select
                label="Incoterms"
                density="compact"
                class="my-1 px-5 text-resumen"
                :items="listIncoterms"
                item-title="name"
                item-value="id"
                v-model="pricingStore.datosPrincipales.idincoterms"
                readonly
              >
                <template #selection="data">
                  {{ chosenOptionTitle(data.internalItem) && `${data.item.name} - ${data.item.description}` }}
                </template>
              </v-select>

              <v-autocomplete
                label="Puerto Origen"
                class="my-1 px-5 text-resumen"
                density="compact"
                :rules="[(v) => !!v || 'Dato requerido']"
                validate-on="blur"
                :items="pricingStore.listPortBegin"
                item-title="name"
                item-value="id_port"
                v-model="pricingStore.datosPrincipales.idorigen"
              >
                <template #selection="{ internalItem }">{{ chosenOptionTitle(internalItem) }}</template>
              </v-autocomplete>

              <v-autocomplete
                label="Puerto Destino"
                class="my-1 px-5 text-resumen"
                density="compact"
                :rules="[(v) => !!v || 'Dato requerido']"
                validate-on="blur"
                :items="pricingStore.listPortEnd"
                item-title="name"
                item-value="id_port"
                v-model="pricingStore.datosPrincipales.iddestino"
              >
                <template #selection="{ internalItem }">{{ chosenOptionTitle(internalItem) }}</template>
              </v-autocomplete>

              <v-text-field
                class="my-1 px-5 text-resumen"
                prefix="$"
                v-model="pricingStore.datosPrincipales.amount"
                label="Valor de la mercancia"
                type="number"
                placeholder="Valor de la mercancia..."
                density="compact"
                readonly
              />
              <p
                class="my-1 px-5 text-resumen"
                v-if="pricingStore.datosPrincipales.numerobultos"
              >
                <b>Nro Bultos :</b>
                {{ pricingStore.datosPrincipales.numerobultos }} uni.
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="pricingStore.datosPrincipales.peso"
              >
                <b>Peso :</b>
                {{ pricingStore.datosPrincipales.peso }} kg
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="pricingStore.datosPrincipales.volumen"
              >
                <b>Volumen :</b>
                {{ pricingStore.datosPrincipales.volumen }} m
                <sup>3</sup>
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="isAereoPricing && pesoCargable !== null"
              >
                <b>Peso cargable: </b> {{ pesoCargable }} kg
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="isAereoPricing && pesoVolumetrico !== null"
              >
                Peso volumétrico: {{ pesoVolumetrico }} kg
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="pricingStore.datosPrincipales.descripcioncarga"
              >
                <b>Desc. Carga :</b>
                {{ pricingStore.datosPrincipales.descripcioncarga }}
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-if="
                  pricingStore.datosPrincipales.containers && pricingStore.datosPrincipales.containers.length > 0
                "
              >
                <b>Contenedores:</b>
              </p>
              <p
                class="my-1 px-5 text-resumen"
                v-for="(container, index) in pricingStore
                  .datosPrincipales.containers"
                :key="index"
              >
                {{ container.description }} :
                {{ container.cantidad }}
              </p>
            </v-card-text>
          </v-row>
        </v-card>
      </v-row>
    </div>
    <AduanaQuoteSummary v-if="QUOTE_FORM_ROUTES.includes(String(route.name))" />
    <div
      class="centrado"
      v-if="Number(branch.porcentaje_config) < 100"
    >
      <h3>Avance de Configuración</h3>
      <v-progress-circular
        :rotate="360"
        :size="100"
        :width="15"
        :model-value="branch.porcentaje_config"
        color="teal"
      >
        {{ branch.porcentaje_config }} %
      </v-progress-circular>
      <v-btn
        color="#4256BE"
        class="mt-2"
        size="small"
        @click="
          router.push({
            name: 'ConfiguracionInicial',
          })
        "
      >
        Continuar Configuración
      </v-btn>
    </div>

    <v-dialog
      v-model="dialogTutorial"
      persistent
      max-width="60%"
      v-if="dialogTutorial"
    >
      <v-card>
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color=""
            @click="dialogTutorial = false"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <iframe
            width="100%"
            height="600px"
            src="https://www.youtube.com/embed/yvrDuoS3Fzo?si=t8utZVHDTsiCSGLH"
            title="Tutorial ACO"
            frameborder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen
          />
        </v-card-text>
      </v-card>
    </v-dialog>
    <SesionesActivas v-model="dialogSesiones" />
    <MiPerfil
      v-model="dialogPerfil"
      @actualizado="alActualizarPerfil"
    />
  </div>
</template>

<style lang="scss" scoped>
.type__btn {
  cursor: pointer !important;
}

.sucursal {
  position: absolute;
  bottom: 0px;
  // background: #252c32;
  // color: white;
  margin-left: 60px;
  width: 240px;
}
.btn__logout {
  position: absolute;
  bottom: 0px;
  background: #252c32;
  color: white;
  margin-left: 60px;
  width: 240px;
}
.custom-card-title {
  background-color: #64b5f6 !important;
}
.text-resumen {
  font-size: 0.8rem;
}
.header {
  background: #37474f;
  color: #ffffff;
}
.header_datos {
  padding-left: auto 25px !important;
  text-align: center;
}
.sucursalName {
  font-weight: bold;
  align-content: center;
  font-size: 1.1rem;
}
.person {
  color: #ffffff;
  font-size: 0.8rem;
  font-weight: bold;
}
.avatar {
  align-content: center;
  text-align: center;
  cursor: pointer;
}
.datosPricing {
  min-width: 100%;
}
.centrado {
  margin: 5% 0%;
  display: grid;
  place-items: center;
}
.treeview-label {
  white-space: normal;
  word-break: break-word;
  // max-width: 50px;
}
.full-width-link {
  display: block;
  width: 100%;
  padding: 8px 16px;
}
/* menú de la cuenta: cabecera azul con avatar y opciones en filas (Mi perfil, Sesiones activas, Cerrar sesión) */
.cuenta.v-card {
  width: 360px;
  max-width: calc(100vw - 24px);
  border-radius: 22px !important;
  overflow: hidden;
  box-shadow: 0 18px 40px rgba(10, 31, 68, 0.22) !important;
}
.cuenta__head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 22px 20px;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(135deg, #0a3a9c 0%, #0b4fbf 55%, #1f74e0 100%);
}
.cuenta__head::after {
  content: "";
  position: absolute;
  right: -60px;
  bottom: -90px;
  width: 260px;
  height: 180px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  pointer-events: none;
}
.cuenta__avatar {
  position: relative;
  flex: 0 0 auto;
  border: 3px solid #fff;
  border-radius: 50%;
}
.cuenta__online {
  position: absolute;
  right: 0;
  bottom: 2px;
  width: 16px;
  height: 16px;
  border: 3px solid #fff;
  border-radius: 50%;
  background: #22c55e;
}
.cuenta__datos {
  position: relative;
  z-index: 1;
  min-width: 0;
}
.cuenta__nombre {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  line-height: 1.25;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
.cuenta__rol {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  font-size: 0.95rem;
  opacity: 0.92;
}
.cuenta__opciones {
  padding: 8px 10px 10px;
}
.cuenta__opcion {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 14px 12px;
  border-radius: 14px;
  text-align: left;
  color: #0a1f44;
  transition: background-color 0.15s ease;
}
.cuenta__opcion + .cuenta__opcion:not(.cuenta__opcion--salir) {
  border-top: 1px solid #e3eaf5;
  border-radius: 0 0 14px 14px;
}
.cuenta__opcion:hover,
.cuenta__opcion:focus-visible {
  background: #f1f6ff;
  outline: none;
}
.cuenta__icono {
  flex: 0 0 auto;
  color: #0b3f99;
}
.cuenta__texto {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}
.cuenta__texto strong {
  font-size: 1rem;
  font-weight: 800;
}
.cuenta__texto small {
  font-size: 0.85rem;
  color: #5b6b84;
}
.cuenta__chevron {
  flex: 0 0 auto;
  color: #6b7a93;
}
.cuenta__opcion--salir {
  margin-top: 6px;
  background: #fdecef;
  color: #d0122b;
}
.cuenta__opcion--salir .cuenta__icono,
.cuenta__opcion--salir small {
  color: #e0475b;
}
.cuenta__opcion--salir:hover,
.cuenta__opcion--salir:focus-visible {
  background: #fbdde3;
}
</style>
