<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, triggerRef } from "vue";
import Swal from "sweetalert2";
import "@/styles/aco-ui.css";
import { readSheet } from "read-excel-file/browser";
import { useAppStore } from "@/stores/app";
import { request } from "@/utils/request";
import {
  aplicarSeleccion,
  decodificarCsv,
  esCsv,
  esRegistrable,
  leerCsv,
  mismasFilas,
  type CampoCatalogo,
  type Catalogos,
  type Seleccion,
} from "../CargaMasivaMaster/masterBulkLoad";
import {
  CAMPOS_HOUSE,
  amarrar,
  armarEnvioHouses,
  desamarrar,
  leerHouses,
  mismoExpediente,
  opcionesDe,
  type FilaHouse,
  type LecturaHouses,
  type MasterCarga,
} from "./houseBulkLoad";
import { revisarExistentes } from "../CargaMasivaMaster/existentes";

interface Sucursal {
  id: number;
  trade_name: string;
  status: number;
  expedientes: number;
}

const URL = import.meta.env.VITE_URL_MAIN;
const SIN_MASTERS = "Esta sucursal no tiene expedientes (masters). Carga primero los masters en «1. Carga masiva master».";
const CAMPO_MASTER = "__master";

const appStore = useAppStore();

const sucursales = ref<Sucursal[]>([]);
const idSucursal = ref<number | null>(null);
const catalogos = shallowRef<Catalogos | null>(null);
const masters = shallowRef<MasterCarga[]>([]);
const cargados = shallowRef<string[]>([]);
const cargando = ref(false);
const guardando = ref(false);
// Aviso de lo que está pasando: la lectura y el cruce de miles de registros pueden tardar unos segundos
const procesando = ref<string | null>(null);
const pintarAviso = () => new Promise((listo) => requestAnimationFrame(() => setTimeout(listo, 0)));
const archivo = ref<File | null>(null);
const lectura = shallowRef<LecturaHouses | null>(null);
const tab = ref("amarrados");
const POR_PAGINA = 10;
const pagina = ref<Record<string, number>>({ amarrados: 1, sinExpediente: 1 });

const sucursal = computed(() => sucursales.value.find((s) => s.id === idSucursal.value) ?? null);
const sinMasters = computed(() => Boolean(catalogos.value) && !masters.value.length);
const filas = computed(() => lectura.value?.filas ?? []);
const amarrados = computed(() => filas.value.filter((f) => f.idMaster !== null));
const sinExpediente = computed(() => filas.value.filter((f) => f.idMaster === null));
const descartadas = computed(() => lectura.value?.descartadas ?? []);
const puedeCargarArchivo = computed(() => Boolean(catalogos.value) && !sinMasters.value && !cargando.value);

const mastersPorId = computed(() => new Map(masters.value.map((m) => [m.id, m])));
const nombreMaster = (m: MasterCarga) =>
  [m.code_master, m.codemasteringreso, m.nro_mbl ? `MBL ${m.nro_mbl}` : ""].filter(Boolean).join(" · ");
const itemsMasters = computed(() => masters.value.map((m) => ({ value: m.id, title: nombreMaster(m) })));
// El master con el mismo MBL va primero y marcado como sugerido
const itemsMasterFila = (fila: FilaHouse) => {
  const sugerido = fila.sugerido ? mastersPorId.value.get(fila.sugerido) : undefined;
  if (!sugerido) return itemsMasters.value;
  return [
    { value: sugerido.id, title: `Sugerido (mismo MBL): ${nombreMaster(sugerido)}` },
    ...itemsMasters.value.filter((i) => i.value !== sugerido.id),
  ];
};

const opcionesBd = computed(() =>
  Object.fromEntries(
    CAMPOS_HOUSE.map((c) => [
      c.campo,
      catalogos.value
        ? opcionesDe(catalogos.value, c).map((o) => ({ value: o.id as Seleccion, title: o.pais ? `${o.name} (${o.pais})` : o.name }))
        : [],
    ]),
  ),
);

// Nombre de cada id por campo, para pintar la celda sin montar el combo (catálogos de miles de registros)
const nombresBd = computed(() =>
  Object.fromEntries(
    CAMPOS_HOUSE.map((c) => [c.campo, new Map((opcionesBd.value[c.campo] ?? []).map((o) => [o.value, o.title]))]),
  ),
);

// Solo una celda a la vez monta el autocomplete con la lista completa
const editando = ref<string | null>(null);
const clave = (fila: FilaHouse, campo: string) => `${fila.key}:${campo}`;
const cerrarEdicion = () => {
  editando.value = null;
};

// Con miles de opciones el buscador tarda en abrir en una PC lenta: la celda avisa mientras tanto
const abriendo = ref<string | null>(null);
async function abrirCelda(fila: FilaHouse, campo: string) {
  const k = clave(fila, campo);
  abriendo.value = k;
  await pintarAviso();
  editando.value = k;
  abriendo.value = null;
}

const textoCelda = (fila: FilaHouse, campo: CampoCatalogo) => {
  const celda = fila.celdas[campo.campo];
  if (!celda || celda.seleccion === null) return "";
  if (celda.seleccion === "nuevo") return campo.catalogo === "modality" ? "Se creará (catálogo general)" : "Se creará";
  return nombresBd.value[campo.campo]?.get(celda.seleccion) ?? "";
};

// La opción de crear nombra el valor del Excel: "Crear: ADUANA"
const itemsCelda = (campo: CampoCatalogo, excel: string) => {
  const bd = opcionesBd.value[campo.campo] ?? [];
  if (!esRegistrable(campo.catalogo) || !excel.trim()) return bd;
  return [{ value: "nuevo" as Seleccion, title: `Crear: ${excel.trim()}` }, ...bd];
};

const ayudaCelda = (fila: FilaHouse, campo: CampoCatalogo) => {
  const celda = fila.celdas[campo.campo];
  if (!celda) return "";
  const donde = campo.catalogo === "modality" ? "en el catálogo general" : "en esta empresa";
  if (celda.estado === "nuevo") return `"${celda.excel}" no existe ${donde}. Se creará al guardar.`;
  if (celda.estado === "sugerido") return `Sugerido para "${celda.excel}". Revisa que sea el correcto.`;
  if (celda.estado === "falta") {
    return campo.catalogo === "vendedor"
      ? `"${celda.excel}" no es un usuario de la empresa y quedará vacío. Elige un vendedor si corresponde.`
      : `"${celda.excel}" no existe y quedará vacío. Elige una opción si corresponde.`;
  }
  return "";
};

const headers = computed(() => [
  { title: "Fila", key: "fila", width: 60 },
  { title: "ID", key: "id", minWidth: 90 },
  { title: "Expediente (Excel)", key: "expediente", minWidth: 140 },
  { title: "Expediente (master)", key: CAMPO_MASTER, minWidth: 300, sortable: false },
  { title: "House (HBL)", key: "nroHbl", minWidth: 140 },
  ...CAMPOS_HOUSE.flatMap((c) => [
    { title: c.titulo, key: `${c.campo}__bd`, minWidth: 240, sortable: false },
    { title: `${c.titulo} (Excel)`, key: `${c.campo}__excel`, minWidth: 160, sortable: false },
  ]),
  { title: "Peso (kg)", key: "peso", minWidth: 100 },
  { title: "Volumen (m³)", key: "volumen", minWidth: 110 },
  { title: "ETD", key: "fechaEtd", minWidth: 100 },
  { title: "ETA", key: "fechaEta", minWidth: 100 },
]);

const resumen = computed(() => {
  if (!filas.value.length) return null;
  const envio = armarEnvioHouses(filas.value, archivo.value?.name ?? "");
  const porCatalogo = new Map<string, string[]>();
  envio.nuevos.forEach((n) => porCatalogo.set(n.catalogo, [...(porCatalogo.get(n.catalogo) ?? []), n.name]));
  return { houses: envio.houses.length, nuevos: envio.nuevos.length, porCatalogo };
});

const NOMBRE_CATALOGO: Record<string, string> = {
  entity: "Entidades",
  port: "Puertos",
  motonave: "Motonaves",
  shipment: "Tipos de embarque",
  modality: "Sentidos",
  coin: "Monedas",
};

const tituloSucursal = (s: Sucursal) => `${s.trade_name} · ${s.expedientes} expedientes`;
const listaDe = (nombre: string) => (nombre === "amarrados" ? amarrados.value : sinExpediente.value);
const paginas = (nombre: string) => Math.max(1, Math.ceil(listaDe(nombre).length / POR_PAGINA));
const rangoPagina = (nombre: string) => {
  const total = listaDe(nombre).length;
  if (!total) return "Sin registros";
  const desde = ((pagina.value[nombre] ?? 1) - 1) * POR_PAGINA + 1;
  return `Mostrando ${desde} – ${Math.min(desde + POR_PAGINA - 1, total)} de ${total} registros`;
};
const formato = (n: number | null) => (n === null ? "" : n.toLocaleString("es", { maximumFractionDigits: 4 }));
const fechaCorta = (f: string | null) => (f ? f.split("-").reverse().join("/") : "");

async function cargarSucursales() {
  const res = await request<Sucursal>({ method: "get", url: `${URL}carga_masiva_house/sucursales` });
  if (res.estadoflag) sucursales.value = res.data;
  else await Swal.fire({ icon: "warning", text: res.mensaje });
}

onMounted(async () => {
  appStore.mainTitle = "CARGA MASIVA HOUSE";
  procesando.value = "Cargando las sucursales…";
  await cargarSucursales();
  procesando.value = null;
});

async function elegirSucursal(id: number | null) {
  catalogos.value = null;
  masters.value = [];
  cargados.value = [];
  lectura.value = null;
  archivo.value = null;
  if (!id) return;

  // Si ya tiene houses, se pregunta si se eliminan (con clave de administrador) o se mantienen
  cargando.value = true;
  const nombre = sucursal.value?.trade_name ?? "la sucursal";
  const revision = await revisarExistentes("house", id, nombre, (texto) => (procesando.value = texto));
  if (revision === "bloqueada") {
    cargando.value = false;
    idSucursal.value = null;
    return;
  }

  procesando.value = `Cargando los expedientes y datos de ${nombre}…`;
  const res = await request<{ masters: MasterCarga[]; cargados: string[]; catalogos: Catalogos }>({
    method: "get",
    url: `${URL}carga_masiva_house/catalogos`,
    params: { id_branch: id },
  });
  cargando.value = false;
  procesando.value = null;

  if (!res.estadoflag || !res.data[0]) {
    await Swal.fire({ icon: "warning", text: res.mensaje });
    return;
  }
  const [datos] = res.data;
  masters.value = datos.masters;
  cargados.value = datos.cargados;
  catalogos.value = datos.catalogos;
  if (!datos.masters.length) await Swal.fire({ icon: "warning", text: SIN_MASTERS });
}

async function leerArchivo(file: File | File[] | null) {
  const elegido = Array.isArray(file) ? (file[0] ?? null) : file;
  lectura.value = null;
  if (!elegido || !catalogos.value) return;

  cargando.value = true;
  procesando.value = `Leyendo ${elegido.name}, buscando el expediente de cada house y sus datos en los catálogos…`;
  await pintarAviso();
  try {
    // Solo la primera hoja del Excel
    const rows = esCsv(elegido.name)
      ? leerCsv(decodificarCsv(await elegido.arrayBuffer()))
      : ((await readSheet(elegido)) as unknown[][]);
    const resultado = leerHouses(rows, catalogos.value, masters.value, cargados.value);
    procesando.value = null;
    if (resultado.faltanColumnas.length) {
      await Swal.fire({
        icon: "error",
        title: "El archivo no tiene el formato de la plantilla",
        text: `Faltan las columnas: ${resultado.faltanColumnas.join(", ")}`,
      });
      return;
    }
    lectura.value = resultado;
    pagina.value = { amarrados: 1, sinExpediente: 1 };
    tab.value = resultado.filas.some((f) => f.idMaster !== null) ? "amarrados" : "sinExpediente";
  } catch {
    procesando.value = null;
    await Swal.fire({ icon: "error", text: "No pudimos leer el archivo. Revisa que sea un Excel (.xlsx) o CSV de la plantilla de houses." });
  } finally {
    cargando.value = false;
    procesando.value = null;
  }
}

async function elegirDato(fila: FilaHouse, campo: CampoCatalogo, valor: Seleccion) {
  cerrarEdicion();
  if (!catalogos.value) return;
  const opciones = opcionesDe(catalogos.value, campo);
  aplicarSeleccion([fila], campo.campo, valor, opciones);
  triggerRef(lectura);

  const excel = fila.celdas[campo.campo]?.excel ?? "";
  const otras = excel.trim()
    ? mismasFilas(filas.value, campo.campo, excel).filter((f) => f !== fila && f.celdas[campo.campo]?.seleccion !== valor)
    : [];
  if (!otras.length) return;

  const elegido = valor === "nuevo" ? `Crear: ${excel.trim()}` : (opciones.find((o) => o.id === valor)?.name ?? "vacío");
  // Se abre cuando termina el clic del combo: si no, ese mismo clic la cerraba como un NO
  await new Promise((listo) => setTimeout(listo, 0));
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: campo.titulo,
    text: `¿Desea cambiar todos los "${excel}" a "${elegido}"? (${otras.length} filas más)`,
    showCancelButton: true,
    confirmButtonText: "SÍ",
    cancelButtonText: "NO",
    allowOutsideClick: false,
    focusConfirm: true,
  });
  if (!isConfirmed) return;
  procesando.value = `Cambiando ${otras.length} filas con "${excel.trim()}"…`;
  await pintarAviso();
  aplicarSeleccion(otras, campo.campo, valor, opciones);
  triggerRef(lectura);
  await pintarAviso();
  procesando.value = null;
}

const escaparHtml = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Amarra el house al master elegido, previa confirmación; ofrece amarrar también los de su mismo EXPEDIENTE */
async function elegirMaster(fila: FilaHouse, idMaster: number | null) {
  cerrarEdicion();
  const master = idMaster ? mastersPorId.value.get(idMaster) : undefined;
  if (!master) return;
  const otros = mismoExpediente(filas.value, fila);

  await new Promise((listo) => setTimeout(listo, 0));
  const { isConfirmed, value } = await Swal.fire({
    icon: "question",
    title: "Amarrar house al expediente",
    html: `¿Amarrar el house <b>${escaparHtml(fila.id)}</b>${fila.nroHbl ? ` (HBL ${escaparHtml(fila.nroHbl)})` : ""}
      al expediente <b>${escaparHtml(nombreMaster(master))}</b>?<br>Pasará a la pestaña «Amarrados» y se cargará al guardar.`,
    ...(otros.length
      ? {
          input: "checkbox" as const,
          inputValue: 1,
          inputPlaceholder: `Amarrar también los otros ${otros.length} houses del expediente ${fila.expediente}`,
        }
      : {}),
    showCancelButton: true,
    confirmButtonText: "Amarrar",
    cancelButtonText: "Cancelar",
    allowOutsideClick: false,
    focusConfirm: true,
  });
  if (!isConfirmed) return;

  const grupo = [fila, ...(otros.length && value ? otros : [])];
  amarrar(grupo, master.id);
  triggerRef(lectura);
  await Swal.fire({
    toast: true,
    position: "top-end",
    icon: "success",
    title: grupo.length === 1 ? "El house pasó a «Amarrados»" : `${grupo.length} houses pasaron a «Amarrados»`,
    showConfirmButton: false,
    timer: 3000,
  });
}

function quitarMaster(fila: FilaHouse) {
  desamarrar(fila);
  triggerRef(lectura);
}

const claseCelda = (fila: FilaHouse, campo: string) => `celda-${fila.celdas[campo]?.estado ?? "vacio"}`;

const ESPERA_CONFIRMAR = 5;

/** Resumen antes de guardar; si quedan houses sin expediente o sin vendedor, Guardar se habilita a los 5 s para que se lea el aviso */
function confirmarGuardado(houses: number, nuevos: number) {
  const sinMaster = sinExpediente.value.length;
  // Se permite guardar sin vendedor, pero se avisa cuántos quedarán así
  const sinVendedor = amarrados.value.filter((f) => f.celdas.id_vendedor?.seleccion == null).length;
  const empresa = escaparHtml(sucursal.value?.trade_name ?? "la sucursal");
  const lineas = [
    `El archivo tiene <b>${filas.value.length}</b> houses válidos.`,
    `Se cargarán <b>${houses}</b> houses amarrados a sus expedientes en <b>${empresa}</b>, cada uno con su control de gastos.`,
    sinMaster
      ? `<b>${sinMaster}</b> houses no tienen expediente y <b>no se cargarán</b>. Puedes amarrarlos en la pestaña «Sin expediente».`
      : "",
    descartadas.value.length ? `<b>${descartadas.value.length}</b> filas descartadas no se cargan.` : "",
    sinVendedor
      ? `<b>${sinVendedor}</b> houses se guardarán <b>sin vendedor</b>. Si deben tenerlo, elígelo en la columna «Vendedor» antes de guardar.`
      : "",
    nuevos ? `Se crearán <b>${nuevos}</b> datos que no existen en los catálogos de la empresa.` : "",
  ].filter(Boolean);

  const espera = sinMaster || sinVendedor ? ESPERA_CONFIRMAR : 0;
  let reloj: ReturnType<typeof setInterval> | undefined;
  return Swal.fire({
    icon: espera ? "warning" : "question",
    title: sinMaster ? "Hay houses sin expediente" : sinVendedor ? "Hay houses sin vendedor" : "Guardar carga masiva de houses",
    html: `<ul style="text-align:left;margin:0;padding-left:1.2em;line-height:1.5">${lineas.map((l) => `<li>${l}</li>`).join("")}</ul>`,
    showCancelButton: true,
    confirmButtonText: espera ? `Guardar (${espera})` : "Guardar",
    cancelButtonText: "Cancelar",
    allowOutsideClick: false,
    focusCancel: true,
    didOpen: () => {
      const boton = Swal.getConfirmButton();
      if (!boton || !espera) return;
      let restante = espera;
      boton.disabled = true;
      reloj = setInterval(() => {
        restante -= 1;
        if (restante > 0) {
          boton.textContent = `Guardar (${restante})`;
          return;
        }
        clearInterval(reloj);
        boton.textContent = "Guardar";
        boton.disabled = false;
      }, 1000);
    },
    willClose: () => clearInterval(reloj),
  });
}

async function guardar() {
  if (!idSucursal.value || !resumen.value) return;
  const { isConfirmed } = await confirmarGuardado(resumen.value.houses, resumen.value.nuevos);
  if (!isConfirmed) return;

  guardando.value = true;
  procesando.value = `Guardando ${resumen.value.houses} houses en ${sucursal.value?.trade_name ?? "la sucursal"}, cada uno con su control de gastos y su seguimiento. Puede tardar hasta un minuto; no cierres esta pantalla.`;
  await pintarAviso();
  const envio = armarEnvioHouses(filas.value, archivo.value?.name ?? "");
  const res = await request({
    method: "post",
    url: `${URL}carga_masiva_house`,
    data: { id_branch: idSucursal.value, ...envio },
    headers: { "Content-Type": "application/json" },
  });
  guardando.value = false;
  procesando.value = null;

  await Swal.fire({ icon: res.estadoflag ? "success" : "warning", text: res.mensaje });
  if (res.estadoflag) {
    procesando.value = "Actualizando los datos de la sucursal…";
    await cargarSucursales();
    procesando.value = null;
    // Carga terminada: la pantalla vuelve al inicio
    idSucursal.value = null;
    catalogos.value = null;
    masters.value = [];
    cargados.value = [];
    lectura.value = null;
    archivo.value = null;
  }
}
</script>

<template>
  <v-theme-provider
    theme="aco"
    with-background
    class="aco-ui carga-master"
  >
    <!-- El aviso se monta fuera de la pantalla (en el body): sus estilos no dependen de .aco-ui -->
    <v-overlay
      :model-value="Boolean(procesando)"
      class="align-center justify-center"
      persistent
      scrim="#1B2540"
      :opacity="0.55"
    >
      <div
        class="aviso-carga"
        role="status"
        aria-live="polite"
      >
        <v-progress-circular
          indeterminate
          color="#1967D2"
          size="56"
          width="5"
        />
        <p class="aviso-carga__titulo">
          Procesando, espera un momento
        </p>
        <p class="aviso-carga__texto">
          {{ procesando }}
        </p>
      </div>
    </v-overlay>

    <section class="cabecera">
      <div class="cabecera__titulo">
        <span class="cabecera__icono">
          <v-icon
            icon="mdi-package-variant-closed"
            size="34"
          />
        </span>
        <div>
          <h1 class="aco-title-page cabecera__nombre">
            Houses de embarque
          </h1>
          <p class="aco-caption">
            Cada house se amarra al expediente (master) que trae en el archivo; revisa antes de guardar
          </p>
        </div>
      </div>

      <div class="cabecera__controles">
        <div class="campo-tarjeta">
          <v-icon
            icon="mdi-office-building-outline"
            class="campo-tarjeta__icono"
          />
          <div class="campo-tarjeta__cuerpo">
            <span class="campo-tarjeta__etiqueta">Sucursal</span>
            <v-autocomplete
              v-model="idSucursal"
              :items="sucursales"
              item-value="id"
              :item-title="tituloSucursal"
              placeholder="Elige la sucursal"
              aria-label="Sucursal de los houses"
              variant="plain"
              density="compact"
              hide-details
              clearable
              class="campo-tarjeta__control"
              @update:model-value="elegirSucursal"
            />
          </div>
        </div>
        <div
          class="campo-tarjeta"
          :class="{ 'campo-tarjeta--inactivo': !puedeCargarArchivo }"
        >
          <v-icon
            icon="mdi-microsoft-excel"
            class="campo-tarjeta__icono campo-tarjeta__icono--excel"
          />
          <div class="campo-tarjeta__cuerpo">
            <span class="campo-tarjeta__etiqueta">Archivo Excel o CSV</span>
            <v-file-input
              v-model="archivo"
              accept=".xlsx,.csv"
              :placeholder="puedeCargarArchivo ? 'Sube el archivo de houses' : 'Primero elige la sucursal'"
              aria-label="Archivo de houses en Excel o CSV"
              prepend-icon=""
              append-inner-icon="mdi-tray-arrow-up"
              variant="plain"
              density="compact"
              hide-details
              :disabled="!puedeCargarArchivo"
              class="campo-tarjeta__control"
              @update:model-value="leerArchivo"
            />
          </div>
        </div>
      </div>

      <v-btn
        color="primary"
        variant="flat"
        size="x-large"
        prepend-icon="mdi-content-save"
        class="cabecera__guardar"
        :disabled="!resumen || !resumen.houses"
        :loading="guardando"
        @click="guardar"
      >
        Guardar
      </v-btn>
    </section>

    <v-alert
      v-if="sinMasters"
      type="warning"
      variant="tonal"
      class="mt-4"
    >
      {{ SIN_MASTERS }}
    </v-alert>

    <template v-if="resumen">
      <section
        class="resumen"
        aria-label="Resumen de la carga"
      >
        <div class="kpi kpi--primary">
          <span class="kpi__icono"><v-icon icon="mdi-link-variant" /></span>
          <div>
            <div class="kpi__numero">
              {{ resumen.houses }}
            </div>
            <div class="kpi__texto">
              Houses amarrados a guardar
            </div>
          </div>
        </div>
        <div class="kpi kpi--warning">
          <span class="kpi__icono"><v-icon icon="mdi-link-variant-off" /></span>
          <div>
            <div class="kpi__numero">
              {{ sinExpediente.length }}
            </div>
            <div class="kpi__texto">
              Sin expediente no se cargarán
            </div>
          </div>
        </div>
        <div class="kpi kpi--error">
          <span class="kpi__icono"><v-icon icon="mdi-exclamation-thick" /></span>
          <div>
            <div class="kpi__numero">
              {{ resumen.nuevos }}
            </div>
            <div class="kpi__texto">
              Datos no existen y se crearán
            </div>
          </div>
        </div>
        <div class="kpi kpi--violeta">
          <span class="kpi__icono"><v-icon icon="mdi-file-remove-outline" /></span>
          <div>
            <div class="kpi__numero">
              {{ descartadas.length }}
            </div>
            <div class="kpi__texto">
              Filas descartadas
            </div>
          </div>
        </div>
      </section>

      <v-expansion-panels
        v-if="resumen.nuevos"
        class="aco-card panel-nuevos"
        flat
      >
        <v-expansion-panel>
          <v-expansion-panel-title>
            <v-icon
              icon="mdi-information"
              color="primary"
              class="mr-3"
            />
            <span class="aco-title-row">Ver los datos que se crearán al guardar</span>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <div
              v-for="[catalogo, nombres] in resumen.porCatalogo"
              :key="catalogo"
              class="mb-2"
            >
              <b>{{ NOMBRE_CATALOGO[catalogo] ?? catalogo }} ({{ nombres.length }}):</b>
              {{ nombres.join(", ") }}
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <section class="aco-card tabla-zona">
        <div class="tabla-zona__barra">
          <v-tabs
            v-model="tab"
            class="pestanas"
            hide-slider
          >
            <v-tab
              value="amarrados"
              prepend-icon="mdi-link-variant"
            >
              Amarrados ({{ amarrados.length }})
            </v-tab>
            <v-tab
              value="sinExpediente"
              prepend-icon="mdi-link-variant-off"
            >
              Sin expediente, no se cargan ({{ sinExpediente.length }})
            </v-tab>
            <v-tab
              v-if="descartadas.length"
              value="descartadas"
              prepend-icon="mdi-delete-outline"
            >
              Descartadas ({{ descartadas.length }})
            </v-tab>
          </v-tabs>
          <div
            class="leyenda aco-caption"
            aria-label="Colores de las celdas"
          >
            <span><span class="muestra muestra--ok" /> Coincide</span>
            <span><span class="muestra celda-sugerido" /> Parecido: revisa la sugerencia</span>
            <span><span class="muestra celda-nuevo" /> No existe: se creará</span>
            <span><span class="muestra celda-falta" /> Sin equivalente: quedará vacío</span>
          </div>
        </div>

        <v-window v-model="tab">
          <v-window-item
            v-for="lista in ['amarrados', 'sinExpediente']"
            :key="lista"
            :value="lista"
          >
            <v-alert
              v-if="lista === 'sinExpediente'"
              type="warning"
              variant="tonal"
              density="compact"
              class="ma-3"
            >
              Estos houses no tienen un expediente cargado en la sucursal y <b>no se cargarán</b>.
              Elige su expediente en la columna «Expediente (master)» para amarrarlos; pasarán a «Amarrados».
            </v-alert>
            <v-data-table
              v-model:page="pagina[lista]"
              :headers="headers"
              :items="listaDe(lista)"
              item-value="key"
              :items-per-page="POR_PAGINA"
              density="compact"
              fixed-header
              height="58vh"
              class="tabla-carga"
            >
              <template #[`item.${CAMPO_MASTER}`]="{ item }">
                <div
                  v-if="item.idMaster !== null"
                  class="master-amarrado"
                >
                  <span class="celda-texto">{{ nombreMaster(mastersPorId.get(item.idMaster)!) }}</span>
                  <span
                    class="aco-chip"
                    :class="item.amarre === 'auto' ? 'aco-chip--success' : 'aco-chip--primary'"
                  >
                    {{ item.amarre === "auto" ? "Por su expediente" : "Elegido" }}
                  </span>
                  <v-btn
                    v-if="item.amarre === 'manual'"
                    icon="mdi-link-off"
                    variant="text"
                    size="small"
                    :aria-label="`Quitar el expediente del house ${item.id}`"
                    title="Quitar el expediente: vuelve a «Sin expediente»"
                    @click="quitarMaster(item)"
                  />
                </div>
                <div
                  v-else
                  class="celda celda-nuevo"
                >
                  <v-autocomplete
                    v-if="editando === clave(item, CAMPO_MASTER)"
                    :model-value="null"
                    :items="itemsMasterFila(item)"
                    density="compact"
                    variant="plain"
                    hide-details
                    autofocus
                    menu
                    placeholder="Busca el expediente"
                    aria-label="Expediente (master) del house"
                    @update:model-value="(v) => elegirMaster(item, v)"
                    @update:menu="(abierto) => !abierto && cerrarEdicion()"
                  />
                  <button
                    v-else
                    type="button"
                    class="celda-boton"
                    :aria-label="`Elegir el expediente del house ${item.id}`"
                    :disabled="Boolean(abriendo)"
                    @click="abrirCelda(item, CAMPO_MASTER)"
                  >
                    <span
                      v-if="abriendo === clave(item, CAMPO_MASTER)"
                      class="celda-texto"
                    >
                      <v-progress-circular
                        indeterminate
                        size="16"
                        width="2"
                        color="primary"
                        class="mr-1"
                      />
                      Abriendo la lista…
                    </span>
                    <span
                      v-else
                      class="celda-texto celda-crear"
                    >
                      <v-icon
                        size="small"
                        icon="mdi-link-variant-plus"
                      />
                      {{ item.sugerido ? "Elegir expediente (hay uno sugerido)" : "Elegir expediente" }}
                    </span>
                    <v-icon
                      size="small"
                      icon="mdi-menu-down"
                    />
                  </button>
                </div>
              </template>
              <template
                v-for="c in CAMPOS_HOUSE"
                :key="c.campo"
                #[`item.${c.campo}__bd`]="{ item }"
              >
                <div
                  :class="['celda', claseCelda(item, c.campo)]"
                  :title="ayudaCelda(item, c)"
                >
                  <v-autocomplete
                    v-if="editando === clave(item, c.campo)"
                    :model-value="item.celdas[c.campo]?.seleccion"
                    :items="itemsCelda(c, item.celdas[c.campo]?.excel ?? '')"
                    density="compact"
                    variant="plain"
                    hide-details
                    clearable
                    autofocus
                    menu
                    placeholder="Escribe para buscar"
                    :aria-label="c.titulo"
                    @update:model-value="(v) => elegirDato(item, c, v ?? null)"
                    @update:menu="(abierto) => !abierto && cerrarEdicion()"
                  />
                  <button
                    v-else
                    type="button"
                    class="celda-boton"
                    :aria-label="`${c.titulo}: ${textoCelda(item, c) || 'sin elegir'}. Cambiar`"
                    :disabled="Boolean(abriendo)"
                    @click="abrirCelda(item, c.campo)"
                  >
                    <span
                      v-if="abriendo === clave(item, c.campo)"
                      class="celda-texto"
                    >
                      <v-progress-circular
                        indeterminate
                        size="16"
                        width="2"
                        color="primary"
                        class="mr-1"
                      />
                      Abriendo la lista…
                    </span>
                    <span
                      v-else-if="item.celdas[c.campo]?.seleccion === 'nuevo'"
                      class="celda-texto celda-crear"
                    >
                      <v-icon
                        size="small"
                        icon="mdi-plus-circle-outline"
                      />
                      {{ textoCelda(item, c) }}
                    </span>
                    <span
                      v-else
                      class="celda-texto"
                    >{{ textoCelda(item, c) || "Elegir…" }}</span>
                    <v-icon
                      size="small"
                      icon="mdi-menu-down"
                    />
                  </button>
                </div>
              </template>
              <template
                v-for="c in CAMPOS_HOUSE"
                :key="`${c.campo}-x`"
                #[`item.${c.campo}__excel`]="{ item }"
              >
                <span class="valor-excel">{{ item.celdas[c.campo]?.excel }}</span>
              </template>
              <template #[`item.peso`]="{ item }">
                <span :title="item.convertido ? `Original: ${item.pesoOriginal} ${item.original.PESO_UNIDAD ?? ''}` : ''">
                  {{ formato(item.peso) }}
                </span>
              </template>
              <template #[`item.volumen`]="{ item }">
                <span :title="item.convertido ? `Original: ${item.volumenOriginal} ${item.original.VOLUMEN_UNIDAD ?? ''}` : ''">
                  {{ formato(item.volumen) }}
                  <v-icon
                    v-if="item.convertido"
                    size="x-small"
                    icon="mdi-swap-horizontal"
                    color="warning-strong"
                  />
                </span>
              </template>
              <template #[`item.fechaEtd`]="{ item }">
                {{ fechaCorta(item.fechaEtd) }}
              </template>
              <template #[`item.fechaEta`]="{ item }">
                {{ fechaCorta(item.fechaEta) }}
              </template>
              <template #no-data>
                <div class="vacio">
                  <v-icon
                    icon="mdi-package-variant-closed"
                    size="48"
                    color="primary"
                  />
                  <p class="aco-body valor-excel">
                    No hay houses en esta pestaña.
                  </p>
                </div>
              </template>
              <template #bottom>
                <div class="pie-tabla">
                  <span class="aco-caption pie-tabla__rango">
                    <v-icon
                      icon="mdi-information"
                      color="primary"
                      size="small"
                    />
                    {{ rangoPagina(lista) }}
                  </span>
                  <v-pagination
                    v-model="pagina[lista]"
                    :length="paginas(lista)"
                    :total-visible="5"
                    density="compact"
                    rounded="lg"
                    show-first-last-page
                    active-color="primary"
                    variant="outlined"
                    size="small"
                  />
                </div>
              </template>
            </v-data-table>
          </v-window-item>
          <v-window-item value="descartadas">
            <v-table
              density="compact"
              class="tabla-carga"
            >
              <thead>
                <tr><th>Fila</th><th>ID</th><th>Expediente</th><th>Motivo</th></tr>
              </thead>
              <tbody>
                <tr
                  v-for="d in descartadas"
                  :key="d.fila"
                >
                  <td>{{ d.fila }}</td><td>{{ d.id || "(vacío)" }}</td><td>{{ d.expediente || "(vacío)" }}</td><td>{{ d.motivo }}</td>
                </tr>
              </tbody>
            </v-table>
          </v-window-item>
        </v-window>
      </section>
    </template>
    <section
      v-else
      class="aco-card vacio mt-4"
    >
      <span class="vacio__ilustracion">
        <v-icon
          icon="mdi-package-variant-closed"
          size="72"
        />
      </span>
      <h2 class="vacio__titulo">
        No hay datos para mostrar
      </h2>
      <p class="aco-body valor-excel">
        {{ !idSucursal ? "Elige la sucursal y sube el archivo Excel o CSV de houses." : sinMasters ? SIN_MASTERS : "Sube el archivo Excel o CSV de houses para revisarlo aquí." }}
      </p>
    </section>
  </v-theme-provider>
</template>

<style scoped src="../CargaMasivaMaster/cargaMasiva.css"></style>
<style scoped>
.master-amarrado {
  display: flex;
  align-items: center;
  gap: var(--aco-space-2);
}
</style>
