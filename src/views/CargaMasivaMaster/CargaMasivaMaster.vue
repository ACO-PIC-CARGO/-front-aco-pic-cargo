<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, triggerRef } from "vue";
import Swal from "sweetalert2";
import "@/styles/aco-ui.css";
import { readSheet } from "read-excel-file/browser";
import { useAppStore } from "@/stores/app";
import { request } from "@/utils/request";
import {
  CAMPOS_CATALOGO,
  aplicarSeleccion,
  armarEnvio,
  decodificarCsv,
  esRegistrable,
  esCsv,
  leerCsv,
  leerExcel,
  mismasFilas,
  opcionesDe,
  type CampoCatalogo,
  type Catalogos,
  type FilaCarga,
  type LecturaExcel,
  type Seleccion,
} from "./masterBulkLoad";
import { revisarExistentes } from "./existentes";

interface Sucursal {
  id: number;
  trade_name: string;
  status: number;
  expedientes: number;
}

const URL = import.meta.env.VITE_URL_MAIN;
const CON_EXPEDIENTES =
  "La sucursal escogida contiene ya datos de Expedientes, no se puede realizar. Elimine los expedientes para continuar.";
const COLORES_GRUPO = ["#e3f2fd", "#fce4ec", "#e8f5e9", "#fff3e0", "#ede7f6", "#e0f7fa", "#f9fbe7", "#efebe9"];

const appStore = useAppStore();

const sucursales = ref<Sucursal[]>([]);
const idSucursal = ref<number | null>(null);
const catalogos = shallowRef<Catalogos | null>(null);
const bloqueada = ref(false);
const cargando = ref(false);
const guardando = ref(false);
// Aviso de lo que está pasando: la lectura y el cruce de miles de registros pueden tardar unos segundos
const procesando = ref<string | null>(null);
const pintarAviso = () => new Promise((listo) => requestAnimationFrame(() => setTimeout(listo, 0)));
const archivo = ref<File | null>(null);
const lectura = shallowRef<LecturaExcel | null>(null);
const tab = ref("unicos");
const POR_PAGINA = 10;
const pagina = ref<Record<string, number>>({ unicos: 1, duplicados: 1 });

const sucursal = computed(() => sucursales.value.find((s) => s.id === idSucursal.value) ?? null);
const filas = computed(() => lectura.value?.filas ?? []);
const unicos = computed(() => filas.value.filter((f) => !f.duplicado));
const duplicados = computed(() => filas.value.filter((f) => f.duplicado));
const gruposDuplicados = computed(() => new Set(duplicados.value.map((f) => f.grupo)).size);
const descartadas = computed(() => lectura.value?.descartadas ?? []);
const puedeCargarArchivo = computed(() => Boolean(catalogos.value) && !bloqueada.value && !cargando.value);

const opcionesBd = computed(() =>
  Object.fromEntries(
    CAMPOS_CATALOGO.map((c) => [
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
    CAMPOS_CATALOGO.map((c) => [c.campo, new Map((opcionesBd.value[c.campo] ?? []).map((o) => [o.value, o.title]))]),
  ),
);

// Solo una celda a la vez monta el autocomplete con la lista completa
const editando = ref<string | null>(null);
const claveCelda = (fila: FilaCarga, campo: CampoCatalogo) => `${fila.key}:${campo.campo}`;
const cerrarEdicion = () => {
  editando.value = null;
};

// Con miles de opciones el buscador tarda en abrir en una PC lenta: la celda avisa mientras tanto
const abriendo = ref<string | null>(null);
async function abrirCelda(fila: FilaCarga, campo: CampoCatalogo) {
  const clave = claveCelda(fila, campo);
  abriendo.value = clave;
  await pintarAviso();
  editando.value = clave;
  abriendo.value = null;
}

const textoCelda = (fila: FilaCarga, campo: CampoCatalogo) => {
  const celda = fila.celdas[campo.campo];
  if (!celda || celda.seleccion === null) return "";
  if (celda.seleccion === "nuevo") return campo.catalogo === "modality" ? "Se creará (catálogo general)" : "Se creará";
  return nombresBd.value[campo.campo]?.get(celda.seleccion) ?? "";
};

async function elegir(fila: FilaCarga, campo: CampoCatalogo, valor: Seleccion) {
  cerrarEdicion();
  await cambiar(fila, campo, valor);
}

// La opción de crear nombra el valor del Excel: "Crear: ADUANA"
const itemsCelda = (campo: CampoCatalogo, excel: string) => {
  const bd = opcionesBd.value[campo.campo] ?? [];
  if (!esRegistrable(campo.catalogo) || !excel.trim()) return bd;
  return [{ value: "nuevo" as Seleccion, title: `Crear: ${excel.trim()}` }, ...bd];
};

const ayudaCelda = (fila: FilaCarga, campo: CampoCatalogo) => {
  const celda = fila.celdas[campo.campo];
  if (!celda) return "";
  const donde = campo.catalogo === "modality" ? "en el catálogo general" : "en esta empresa";
  if (celda.estado === "nuevo") return `"${celda.excel}" no existe ${donde}. Se creará al guardar.`;
  if (celda.estado === "sugerido") return `Sugerido para "${celda.excel}". Revisa que sea el correcto.`;
  if (celda.estado === "falta") return `"${celda.excel}" no existe y quedará vacío. Elige una opción si corresponde.`;
  return "";
};

const headers = computed(() => [
  { title: "Fila", key: "fila", width: 60 },
  { title: "Expediente", key: "expediente", minWidth: 130 },
  { title: "Correlativo", key: "codeMaster", minWidth: 110 },
  { title: "Master (MBL)", key: "nroMbl", minWidth: 130 },
  ...CAMPOS_CATALOGO.flatMap((c) => [
    { title: c.titulo, key: `${c.campo}__bd`, minWidth: 240, sortable: false },
    { title: `${c.titulo} (Excel)`, key: `${c.campo}__excel`, minWidth: 160, sortable: false },
  ]),
  { title: "Peso (kg)", key: "peso", minWidth: 100 },
  { title: "Volumen (m³)", key: "volumen", minWidth: 110 },
  { title: "ETD", key: "fechaEtd", minWidth: 100 },
  { title: "ETA", key: "fechaEta", minWidth: 100 },
  { title: "Disponibilidad", key: "fechaDisponibilidad", minWidth: 120 },
]);

const resumen = computed(() => {
  if (!filas.value.length) return null;
  const envio = armarEnvio(filas.value, archivo.value?.name ?? "");
  const porCatalogo = new Map<string, string[]>();
  envio.nuevos.forEach((n) => porCatalogo.set(n.catalogo, [...(porCatalogo.get(n.catalogo) ?? []), n.name]));
  return { expedientes: envio.expedientes.length, nuevos: envio.nuevos.length, porCatalogo };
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
const listaDe = (nombre: string) => (nombre === "unicos" ? unicos.value : duplicados.value);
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
  const res = await request<Sucursal>({ method: "get", url: `${URL}carga_masiva_master/sucursales` });
  if (res.estadoflag) sucursales.value = res.data;
  else await Swal.fire({ icon: "warning", text: res.mensaje });
}

onMounted(async () => {
  appStore.mainTitle = "CARGA MASIVA MASTER";
  procesando.value = "Cargando las sucursales…";
  await cargarSucursales();
  procesando.value = null;
});

async function elegirSucursal(id: number | null) {
  catalogos.value = null;
  lectura.value = null;
  archivo.value = null;
  bloqueada.value = false;
  if (!id) return;

  // Si ya tiene expedientes o houses, se pregunta si se eliminan (con clave de administrador)
  cargando.value = true;
  const nombre = sucursal.value?.trade_name ?? "la sucursal";
  const revision = await revisarExistentes("master", id, nombre, (texto) => (procesando.value = texto));
  if (revision === "bloqueada") {
    cargando.value = false;
    bloqueada.value = true;
    return;
  }
  procesando.value = "Actualizando las sucursales…";
  await cargarSucursales();

  procesando.value = `Cargando los datos de ${nombre}…`;
  const res = await request<{ expedientes: number; catalogos: Catalogos }>({
    method: "get",
    url: `${URL}carga_masiva_master/catalogos`,
    params: { id_branch: id },
  });
  cargando.value = false;
  procesando.value = null;

  if (!res.estadoflag || !res.data[0]) {
    await Swal.fire({ icon: "warning", text: res.mensaje });
    return;
  }
  const [datos] = res.data;
  if (datos.expedientes > 0) {
    bloqueada.value = true;
    await Swal.fire({
      icon: "warning",
      title: `${sucursal.value?.trade_name ?? "Sucursal"}: ${datos.expedientes} expedientes`,
      text: CON_EXPEDIENTES,
    });
    return;
  }
  catalogos.value = datos.catalogos;
}

async function leerArchivo(file: File | File[] | null) {
  const elegido = Array.isArray(file) ? (file[0] ?? null) : file;
  lectura.value = null;
  if (!elegido || !catalogos.value) return;

  cargando.value = true;
  procesando.value = `Leyendo ${elegido.name} y buscando cada dato en los catálogos…`;
  await pintarAviso();
  try {
    const rows = esCsv(elegido.name)
      ? leerCsv(decodificarCsv(await elegido.arrayBuffer()))
      : ((await readSheet(elegido)) as unknown[][]);
    const resultado = leerExcel(rows, catalogos.value);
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
    pagina.value = { unicos: 1, duplicados: 1 };
    tab.value = resultado.filas.some((f) => !f.duplicado) ? "unicos" : "duplicados";
  } catch {
    procesando.value = null;
    await Swal.fire({ icon: "error", text: "No pudimos leer el archivo. Revisa que sea un Excel (.xlsx) o CSV de la plantilla." });
  } finally {
    cargando.value = false;
    procesando.value = null;
  }
}

async function cambiar(fila: FilaCarga, campo: CampoCatalogo, valor: Seleccion) {
  if (!catalogos.value) return;
  const opciones = opcionesDe(catalogos.value, campo);
  aplicarSeleccion([fila], campo.campo, valor, opciones);
  triggerRef(lectura);

  const excel = fila.celdas[campo.campo]?.excel ?? "";
  const otras = excel.trim()
    ? mismasFilas(filas.value, campo.campo, excel).filter((f) => f !== fila && !f.duplicado && f.celdas[campo.campo]?.seleccion !== valor)
    : [];
  if (otras.length) {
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
    if (isConfirmed) {
      procesando.value = `Cambiando ${otras.length} filas con "${excel.trim()}"…`;
      await pintarAviso();
      aplicarSeleccion(otras, campo.campo, valor, opciones);
      triggerRef(lectura);
      await pintarAviso();
      procesando.value = null;
    }
  }
  triggerRef(lectura);
}

const claseCelda = (fila: FilaCarga, campo: string) => `celda-${fila.celdas[campo]?.estado ?? "vacio"}`;
const propsFila = ({ item }: { item: FilaCarga }) =>
  item.duplicado ? { style: { background: COLORES_GRUPO[(item.grupo - 1) % COLORES_GRUPO.length] } } : {};

const ESPERA_CONFIRMAR = 5;
const escaparHtml = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Resumen antes de guardar; si hay duplicados, el botón Guardar se habilita a los 5 s para que se lea el aviso */
function confirmarGuardado(expedientes: number, nuevos: number) {
  const totalFilas = filas.value.length;
  const repetidos = gruposDuplicados.value;
  const filasRepetidas = duplicados.value.length;
  const empresa = escaparHtml(sucursal.value?.trade_name ?? "la sucursal");
  const lineas = [
    `El archivo tiene <b>${totalFilas}</b> filas con expediente.`,
    `Se crearán <b>${expedientes}</b> expedientes en <b>${empresa}</b>.`,
    repetidos
      ? `<b>${repetidos}</b> expedientes vienen repetidos en <b>${filasRepetidas}</b> filas y <b>no se cargarán</b>. Si deben cargarse, corrige el archivo y vuelve a subirlo.`
      : "",
    descartadas.value.length ? `<b>${descartadas.value.length}</b> filas sin expediente válido no se cargan.` : "",
    nuevos ? `Se crearán <b>${nuevos}</b> datos que no existen en los catálogos de la empresa.` : "",
  ].filter(Boolean);

  const espera = repetidos ? ESPERA_CONFIRMAR : 0;
  let reloj: ReturnType<typeof setInterval> | undefined;
  return Swal.fire({
    icon: espera ? "warning" : "question",
    title: espera ? "Hay expedientes duplicados" : "Guardar carga masiva",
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
  const { isConfirmed } = await confirmarGuardado(resumen.value.expedientes, resumen.value.nuevos);
  if (!isConfirmed) return;

  guardando.value = true;
  procesando.value = `Guardando ${resumen.value.expedientes} expedientes en ${sucursal.value?.trade_name ?? "la sucursal"}. Puede tardar unos segundos; no cierres esta pantalla.`;
  await pintarAviso();
  const envio = armarEnvio(filas.value, archivo.value?.name ?? "");
  const res = await request({
    method: "post",
    url: `${URL}carga_masiva_master`,
    data: { id_branch: idSucursal.value, ...envio },
    headers: { "Content-Type": "application/json" },
  });
  guardando.value = false;
  procesando.value = null;

  await Swal.fire({ icon: res.estadoflag ? "success" : "warning", text: res.mensaje });
  if (res.estadoflag) {
    // Carga terminada: la pantalla vuelve al inicio (la sucursal ya tiene los expedientes recién cargados)
    procesando.value = "Actualizando las sucursales…";
    await cargarSucursales();
    procesando.value = null;
    idSucursal.value = null;
    catalogos.value = null;
    lectura.value = null;
    archivo.value = null;
    bloqueada.value = false;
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
            icon="mdi-ferry"
            size="34"
          />
        </span>
        <div>
          <h1 class="aco-title-page cabecera__nombre">
            Expedientes de embarque
          </h1>
          <p class="aco-caption">
            Elige la sucursal, sube el archivo y revisa la información antes de guardar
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
              aria-label="Sucursal donde se cargan los expedientes"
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
              :placeholder="puedeCargarArchivo ? 'Sube el archivo de expedientes' : 'Primero elige la sucursal'"
              aria-label="Archivo de expedientes en Excel o CSV"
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
        :disabled="!resumen || !resumen.expedientes || bloqueada"
        :loading="guardando"
        @click="guardar"
      >
        Guardar
      </v-btn>
    </section>

    <v-alert
      v-if="bloqueada"
      type="warning"
      variant="tonal"
      class="mt-4"
    >
      {{ CON_EXPEDIENTES }}
    </v-alert>

    <template v-if="resumen">
      <section
        class="resumen"
        aria-label="Resumen de la carga"
      >
        <div class="kpi kpi--primary">
          <span class="kpi__icono"><v-icon icon="mdi-format-list-bulleted" /></span>
          <div>
            <div class="kpi__numero">
              {{ resumen.expedientes }}
            </div>
            <div class="kpi__texto">
              Expedientes a guardar
            </div>
          </div>
        </div>
        <div class="kpi kpi--warning">
          <span class="kpi__icono"><v-icon icon="mdi-content-copy" /></span>
          <div>
            <div class="kpi__numero">
              {{ gruposDuplicados }}
            </div>
            <div class="kpi__texto">
              Duplicados no se cargarán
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
              Filas sin expediente válido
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
              value="unicos"
              prepend-icon="mdi-file-document-multiple-outline"
            >
              Sin duplicados ({{ unicos.length }})
            </v-tab>
            <v-tab
              value="duplicados"
              prepend-icon="mdi-content-duplicate"
            >
              Duplicados, no se cargan ({{ duplicados.length }})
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
            v-for="lista in ['unicos', 'duplicados']"
            :key="lista"
            :value="lista"
          >
            <v-alert
              v-if="lista === 'duplicados'"
              type="warning"
              variant="tonal"
              density="compact"
              class="ma-3"
            >
              Estos expedientes están repetidos en el archivo y <b>no se cargarán</b>. Cada color es un mismo expediente.
              Si deben cargarse, corrige el archivo para que cada expediente aparezca una sola vez y vuelve a subirlo.
            </v-alert>
            <v-data-table
              v-model:page="pagina[lista]"
              :headers="headers"
              :items="listaDe(lista)"
              item-value="key"
              :items-per-page="POR_PAGINA"
              :row-props="propsFila"
              density="compact"
              fixed-header
              height="58vh"
              class="tabla-carga"
            >
              <template
                v-for="c in CAMPOS_CATALOGO"
                :key="c.campo"
                #[`item.${c.campo}__bd`]="{ item }"
              >
                <div
                  :class="['celda', claseCelda(item, c.campo)]"
                  :title="ayudaCelda(item, c)"
                >
                  <v-autocomplete
                    v-if="editando === claveCelda(item, c)"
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
                    @update:model-value="(v) => elegir(item, c, v ?? null)"
                    @update:menu="(abierto) => !abierto && cerrarEdicion()"
                  />
                  <button
                    v-else
                    type="button"
                    class="celda-boton"
                    :aria-label="`${c.titulo}: ${textoCelda(item, c) || 'sin elegir'}. Cambiar`"
                    :disabled="Boolean(abriendo) || item.duplicado"
                    @click="abrirCelda(item, c)"
                  >
                    <span
                      v-if="abriendo === claveCelda(item, c)"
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
                      v-if="!item.duplicado"
                      size="small"
                      icon="mdi-menu-down"
                    />
                  </button>
                </div>
              </template>
              <template
                v-for="c in CAMPOS_CATALOGO"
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
              <template #[`item.fechaDisponibilidad`]="{ item }">
                {{ fechaCorta(item.fechaDisponibilidad) }}
              </template>
              <template #no-data>
                <div class="vacio">
                  <v-icon
                    icon="mdi-ferry"
                    size="48"
                    color="primary"
                  />
                  <p class="aco-body valor-excel">
                    No hay expedientes en esta pestaña.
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
                <tr><th>Fila</th><th>Expediente</th><th>Motivo</th></tr>
              </thead>
              <tbody>
                <tr
                  v-for="d in descartadas"
                  :key="d.fila"
                >
                  <td>{{ d.fila }}</td><td>{{ d.expediente || "(vacío)" }}</td><td>{{ d.motivo }}</td>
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
          icon="mdi-ferry"
          size="72"
        />
      </span>
      <h2 class="vacio__titulo">
        No hay datos para mostrar
      </h2>
      <p class="aco-body valor-excel">
        {{ !idSucursal ? "Elige la sucursal y sube el archivo Excel o CSV de expedientes." : bloqueada ? "Esta sucursal ya tiene expedientes; no se puede cargar." : "Sube el archivo Excel o CSV de expedientes para revisarlo aquí." }}
      </p>
    </section>
  </v-theme-provider>
</template>

<style scoped src="./cargaMasiva.css"></style>
