<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import { readSheet } from "read-excel-file/browser";
import axios from "@/api/http";
import { request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";
import { claveDocumento, conError, enGrupos, matrizDeTexto, type ConfigCarga, type FilaCarga, type ResultadoCarga } from "./cargaMasiva";

// Carga masiva por Excel: descargar el formato, subirlo lleno, revisar los datos y registrar. La usan usuarios, clientes y proveedores.
const { config } = defineProps<{ config: ConfigCarga }>();

const POR_ENVIO = 10;
// Sin la opción "Todos": con miles de filas colgaría el navegador
const POR_PAGINA = [25, 50, 100];
const urlCarga = `${import.meta.env.VITE_URL_MAIN}${config.url}`;

const router = useRouter();
const archivo = ref<File | null>(null);
const filas = ref<FilaCarga[]>([]);
const resultados = ref<ResultadoCarga[]>([]);
const lugares = shallowRef<number | null>(null);
const soloErrores = shallowRef(false);
const descargando = shallowRef(false);
// Filas corregidas en la tabla que el servidor está revisando
const revisando = ref<number[]>([]);
// Opciones por columna, tal como están en el catálogo de la empresa
const listas = shallowRef<Record<string, string[]>>({});
let cola = Promise.resolve();
// Texto del paso en curso; vacío = nada en curso
const proceso = shallowRef("");
const avance = shallowRef(0);

const correctas = computed(() => filas.value.filter((fila) => !conError(fila)));
const conErrores = computed(() => filas.value.filter(conError));
const visibles = computed(() => (soloErrores.value ? conErrores.value : filas.value));
const terminado = computed(() => resultados.value.length > 0 && !proceso.value);
const registrados = computed(() => resultados.value.filter((r) => r.registrado).length);
const sinLugar = computed(() => lugares.value !== null && correctas.value.length > lugares.value);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Al ordenar: primero los errores (los iguales juntos), luego las que tienen aviso y al final las listas
const ordenRevision = (fila: FilaCarga) => {
  if (conError(fila)) return `1 ${Object.values(fila.errores).join(" ")}`;
  return fila.avisos.length ? `2 ${fila.avisos.join(" ")}` : "3";
};
const headers = [
  { title: "Fila", key: "fila", width: 70 },
  { title: "Revisión", key: "revision", value: (fila: FilaCarga) => ordenRevision(fila), minWidth: 260 },
  ...config.columnas.map(({ key, titulo }) => ({ title: titulo, key: `valores.${key}`, sortable: false, minWidth: key === config.corregible ? 210 : config.escogibles?.includes(key) ? 260 : 150 })),
];
const headersResultado = [
  { title: "Fila", key: "fila", width: 70 },
  { title: config.identifica.titulo, key: "nombre" },
  { title: "Resultado", key: "registrado" },
  { title: "Detalle", key: "detalle", sortable: false },
];
const filasResultado = computed(() => {
  const nombres = new Map(filas.value.map((fila) => [fila.fila, fila.valores[config.identifica.key]]));
  return resultados.value.map((r) => ({ ...r, nombre: nombres.get(r.fila) ?? "" }));
});

const textoCelda = (campo: string, valor = "") => config.textoCelda?.(campo, valor) ?? (valor || "—");
const pintar = () => new Promise<void>((listo) => requestAnimationFrame(() => setTimeout(listo)));

function limpiar() {
  filas.value = [];
  resultados.value = [];
  lugares.value = null;
  soloErrores.value = false;
}

async function descargar() {
  descargando.value = true;
  try {
    const { data } = await axios.get<Blob>(`${urlCarga}/plantilla`, { responseType: "blob" });
    if (data.type.includes("json")) throw new Error((JSON.parse(await data.text()) as ApiResponse).mensaje);
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(data);
    enlace.download = config.formato;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  } catch (error) {
    console.error(error);
    Swal.fire({ icon: "error", text: "No pudimos descargar el formato. Intenta de nuevo." });
  }
  descargando.value = false;
}

async function leerArchivo(seleccion: File | File[] | null) {
  limpiar();
  const elegido = Array.isArray(seleccion) ? seleccion[0] : seleccion;
  if (!elegido) return;
  proceso.value = "Leyendo el archivo…";
  avance.value = 0;
  await pintar();
  let matriz: string[][];
  try {
    matriz = matrizDeTexto(await readSheet(elegido));
  } catch (error) {
    console.error(error);
    proceso.value = "";
    archivo.value = null;
    Swal.fire({ icon: "error", title: "No pudimos leer el archivo", text: "Usa el formato descargado y guárdalo como Excel (.xlsx)." });
    return;
  }
  proceso.value = config.leyendo;
  const respuesta = (await request<FilaCarga>({ method: "post", url: `${urlCarga}/validar`, data: { matriz } })) as ApiResponse<
    FilaCarga[]
  > & { lugares?: number | null; listas?: Record<string, string[]> };
  proceso.value = "";
  if (!respuesta.estadoflag) {
    archivo.value = null;
    Swal.fire({ icon: "warning", title: "Revisa el archivo", text: respuesta.mensaje });
    return;
  }
  filas.value = respuesta.data;
  lugares.value = respuesta.lugares ?? null;
  listas.value = respuesta.listas ?? {};
}

/** Revisa otra vez esas filas y las que comparten documento con ellas: pueden haber dejado de estar repetidas, o estarlo ahora. */
async function revisarOtraVez(numeros: number[], documentosAnteriores: string[]) {
  const documento = (fila: FilaCarga) => claveDocumento(fila.valores[config.corregible!]);
  const cambiadas = new Set(numeros);
  const claves = new Set([
    ...documentosAnteriores.map(claveDocumento),
    ...filas.value.filter(({ fila }) => cambiadas.has(fila)).map(documento),
  ]);
  claves.delete("");
  // El servidor numera los repetidos ("J-123-1"): necesita ver el mismo documento y los que ya tienen número
  const esDeLaSerie = (suya: string) =>
    [...claves].some((clave) => suya.startsWith(clave) && /^\d*$/.test(suya.slice(clave.length)));
  const porRevisar = filas.value.filter((fila) => cambiadas.has(fila.fila) || esDeLaSerie(documento(fila)));
  if (!porRevisar.length) return true;
  const enviados = new Map(porRevisar.map((fila) => [fila.fila, fila.valores[config.corregible!]]));
  const respuesta = await request<FilaCarga>({
    method: "post",
    url: `${urlCarga}/validar`,
    data: { filas: porRevisar.map(({ fila, valores }) => ({ fila, valores })) },
  });
  if (!respuesta.estadoflag) {
    Swal.fire({ icon: "warning", title: "No pudimos revisar el cambio", text: respuesta.mensaje });
    return false;
  }
  const revisadas = new Map(respuesta.data.map((fila) => [fila.fila, fila]));
  for (const fila of filas.value) {
    const revisada = revisadas.get(fila.fila);
    if (!revisada) continue;
    Object.assign(fila, { errores: revisada.errores, avisos: revisada.avisos });
    // el servidor pudo numerarlo; si lo volvieron a escribir mientras tanto, vale lo escrito
    const campo = config.corregible!;
    if (fila.valores[campo] === enviados.get(fila.fila)) fila.valores[campo] = revisada.valores[campo] ?? "";
  }
  return true;
}

// De una en una: dos cambios seguidos pueden afectar a las mismas filas
function enCola(numeros: number[], trabajo: () => Promise<void>) {
  revisando.value.push(...numeros);
  cola = cola.then(trabajo).finally(() => {
    for (const numero of numeros) revisando.value.splice(revisando.value.indexOf(numero), 1);
    if (!conErrores.value.length) soloErrores.value = false;
  });
}

function cambiar(campo: string, porCambiar: FilaCarga[], nuevo: string) {
  const anteriores = porCambiar.map((fila) => fila.valores[campo] ?? "");
  const numeros = porCambiar.map(({ fila }) => fila);
  for (const fila of porCambiar) fila.valores[campo] = nuevo;
  enCola(numeros, async () => {
    if (await revisarOtraVez(numeros, campo === config.corregible ? anteriores : [])) return;
    // sin revisar no se puede dar por bueno: vuelve a lo que tenía
    porCambiar.forEach((fila, i) => {
      if (fila.valores[campo] === nuevo) fila.valores[campo] = anteriores[i]!;
    });
  });
}

// Al entrar al combo, lo que se escribe reemplaza al valor actual; si no, buscaría «Estados Unidosmex»
const seleccionarTexto = ({ target }: FocusEvent) => {
  if (target instanceof HTMLInputElement) requestAnimationFrame(() => target.select());
};

const buscarFila = (numero: number) => filas.value.find(({ fila }) => fila === numero)!;

function corregir({ fila: numero }: FilaCarga, evento: Event) {
  const campo = config.corregible!;
  const nuevo = (evento.target as HTMLInputElement).value.trim();
  const fila = buscarFila(numero);
  if (nuevo !== (fila.valores[campo] ?? "")) cambiar(campo, [fila], nuevo);
}

/** Escoge el valor correcto o lo deja en blanco (es opcional); si otras filas traen el mismo valor equivocado, ofrece cambiarlas de una vez. */
async function escoger({ fila: numero }: FilaCarga, campo: string, elegido: string | null) {
  const nuevo = elegido ?? "";
  const fila = buscarFila(numero);
  const anterior = fila.valores[campo] ?? "";
  if (nuevo === anterior) return;
  const iguales = fila.errores[campo]
    ? filas.value.filter((otra) => otra !== fila && otra.errores[campo] && otra.valores[campo]?.toLowerCase() === anterior.toLowerCase())
    : [];
  if (!iguales.length) return cambiar(campo, [fila], nuevo);
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Cambiar todas las que dicen «${anterior}»?`,
    text: `Hay ${plural(iguales.length, "fila más", "filas más")} con ese valor. Quedarían ${nuevo ? `como «${nuevo}»` : "en blanco"}.`,
    showCancelButton: true,
    confirmButtonText: `Sí, cambiar las ${iguales.length + 1}`,
    cancelButtonText: "Solo esta fila",
  });
  cambiar(campo, isConfirmed ? [fila, ...iguales] : [fila], nuevo);
}

function quitar({ fila: numero, valores }: FilaCarga) {
  filas.value = filas.value.filter((item) => item.fila !== numero);
  if (!conErrores.value.length) soloErrores.value = false;
  const documento = config.corregible && valores[config.corregible];
  if (documento) enCola([numero], async () => void (await revisarOtraVez([], [documento])));
}

async function registrar() {
  const porRegistrar = correctas.value;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Registrar ${plural(porRegistrar.length, config.uno, config.varios)}?`,
    text: [
      config.confirmar,
      conErrores.value.length ? `${plural(conErrores.value.length, "fila con errores no se registrará", "filas con errores no se registrarán")}.` : "",
    ].join(" "),
    showCancelButton: true,
    confirmButtonText: "Sí, registrar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;

  const hechos: ResultadoCarga[] = [];
  for (const grupo of enGrupos(porRegistrar, config.porEnvio ?? POR_ENVIO)) {
    proceso.value = `Registrando ${config.varios}: ${hechos.length} de ${porRegistrar.length}…`;
    avance.value = Math.round((hechos.length / porRegistrar.length) * 100);
    const respuesta = await request<ResultadoCarga>({
      method: "post",
      url: urlCarga,
      data: { filas: grupo.map(({ fila, valores }) => ({ fila, valores })) },
    });
    hechos.push(
      ...(respuesta.estadoflag
        ? respuesta.data
        : grupo.map(({ fila }) => ({
            fila,
            registrado: false,
            detalle: `${respuesta.mensaje} Antes de volver a cargarlo, revisa en el listado si quedó registrado.`,
          }))),
    );
  }
  resultados.value = hechos;
  proceso.value = "";
}

function otroArchivo() {
  archivo.value = null;
  limpiar();
}
</script>

<template>
  <v-card class="pa-4 pa-md-6">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <div>
        <h2 class="text-title-large font-weight-bold">
          Carga masiva de {{ config.varios }}
        </h2>
        <p class="text-body-medium text-medium-emphasis">
          Descarga el formato, llénalo y súbelo. Verás los datos antes de registrarlos.
        </p>
      </div>
      <v-spacer />
      <v-btn
        variant="text"
        class="text-none"
        prepend-icon="mdi-arrow-left"
        :disabled="Boolean(proceso)"
        @click="router.push({ name: config.listado })"
      >
        Volver al listado
      </v-btn>
    </div>

    <v-row v-if="!terminado">
      <v-col
        cols="12"
        md="5"
      >
        <p class="font-weight-bold mb-2">
          1. Descarga el formato
        </p>
        <v-btn
          color="success"
          variant="tonal"
          class="text-none"
          prepend-icon="mdi-microsoft-excel"
          :loading="descargando"
          @click="descargar"
        >
          Descargar formato Excel
        </v-btn>
      </v-col>
      <v-col
        cols="12"
        md="7"
      >
        <p class="font-weight-bold mb-2">
          2. Sube el Excel lleno
        </p>
        <v-file-input
          v-model="archivo"
          label="Elegir archivo Excel"
          accept=".xlsx"
          prepend-icon=""
          prepend-inner-icon="mdi-upload"
          variant="outlined"
          density="compact"
          hide-details
          :disabled="Boolean(proceso)"
          @update:model-value="leerArchivo"
        />
      </v-col>
    </v-row>

    <v-alert
      v-if="proceso"
      class="mt-4"
      type="info"
      variant="tonal"
      :text="proceso"
      role="status"
    >
      <template #append>
        <v-progress-circular
          :indeterminate="!avance"
          :model-value="avance"
          size="26"
        />
      </template>
    </v-alert>

    <template v-if="filas.length && !resultados.length">
      <v-divider class="my-5" />
      <div class="d-flex flex-wrap align-center ga-3 mb-3">
        <p class="font-weight-bold">
          3. Revisa los datos
        </p>
        <v-chip
          color="success"
          size="small"
        >
          {{ plural(correctas.length, `${config.uno} listo`, `${config.varios} listos`) }}
        </v-chip>
        <v-chip
          v-if="conErrores.length"
          color="error"
          size="small"
        >
          {{ plural(conErrores.length, "fila con errores", "filas con errores") }}
        </v-chip>
        <v-switch
          v-if="conErrores.length"
          v-model="soloErrores"
          label="Ver solo filas con errores"
          color="error"
          density="compact"
          hide-details
        />
        <v-spacer />
        <v-btn
          color="primary"
          class="text-none"
          prepend-icon="mdi-account-multiple-plus-outline"
          :loading="revisando.length > 0"
          :disabled="!correctas.length || sinLugar || Boolean(proceso) || revisando.length > 0"
          @click="registrar"
        >
          Registrar {{ plural(correctas.length, config.uno, config.varios) }}
        </v-btn>
      </div>
      <v-alert
        v-if="sinLugar"
        type="warning"
        variant="tonal"
        class="mb-3"
        :text="`Tu plan tiene lugar para ${plural(lugares ?? 0, 'usuario más', 'usuarios más')}. Quita filas de la lista o revisa Mi plan.`"
      />
      <v-alert
        v-if="conErrores.length"
        type="info"
        variant="tonal"
        class="mb-3"
        :text="config.ayudaCorregir
          ? `${config.ayudaCorregir} Lo demás se corrige en tu Excel. También puedes registrar solo las filas listas.`
          : 'Corrige las filas con errores en tu Excel y vuelve a subirlo, o registra solo las que están listas.'"
      />
      <v-data-table
        :headers="headers"
        :items="visibles"
        item-value="fila"
        density="comfortable"
        :items-per-page="25"
        :items-per-page-options="POR_PAGINA"
      >
        <template #[`item.revision`]="{ item }">
          <div class="d-flex align-center ga-2 py-2">
            <v-btn
              icon="mdi-close"
              size="x-small"
              variant="text"
              :disabled="Boolean(proceso)"
              :aria-label="`Quitar la fila ${item.fila}`"
              @click="quitar(item)"
            />
            <span
              v-if="revisando.includes(item.fila)"
              class="text-medium-emphasis"
            >Revisando…</span>
            <ul
              v-else-if="conError(item)"
              class="lista text-error"
            >
              <li
                v-for="(mensaje, campo) in item.errores"
                :key="campo"
              >
                {{ mensaje }}
              </li>
            </ul>
            <span
              v-else
              class="text-success"
            >
              Listo
              <span
                v-for="aviso in item.avisos"
                :key="aviso"
                class="d-block text-medium-emphasis"
              >{{ aviso }}</span>
            </span>
          </div>
        </template>
        <template
          v-for="{ key, titulo } in config.columnas"
          :key="key"
          #[`item.valores.${key}`]="{ item }"
        >
          <v-text-field
            v-if="key === config.corregible"
            :model-value="item.valores[key]"
            :aria-label="`Documento de la fila ${item.fila}`"
            placeholder="Escribe el documento"
            persistent-placeholder
            variant="outlined"
            density="compact"
            hide-details
            :error="Boolean(item.errores[key])"
            :disabled="Boolean(proceso)"
            @change="corregir(item, $event)"
          />
          <v-autocomplete
            v-else-if="config.escogibles?.includes(key) && listas[key]?.length"
            :model-value="item.valores[key] || null"
            :items="listas[key]"
            :aria-label="`${titulo} de la fila ${item.fila}`"
            placeholder="En blanco"
            auto-select-first
            clearable
            persistent-placeholder
            no-data-text="No hay opciones con ese texto"
            variant="outlined"
            density="compact"
            hide-details
            :error="Boolean(item.errores[key])"
            :disabled="Boolean(proceso)"
            @focusin="seleccionarTexto"
            @update:model-value="escoger(item, key, $event)"
          />
          <span
            v-else
            :class="{ 'text-error font-weight-bold': item.errores[key] }"
          >{{ textoCelda(key, item.valores[key]) }}</span>
        </template>
      </v-data-table>
    </template>

    <template v-if="terminado">
      <v-alert
        :type="registrados === resultados.length ? 'success' : 'warning'"
        variant="tonal"
        class="mb-4"
        :text="`Registramos ${registrados} de ${plural(resultados.length, config.uno, config.varios)}.`"
      />
      <v-data-table
        :headers="headersResultado"
        :items="filasResultado"
        item-value="fila"
        density="comfortable"
        :items-per-page="25"
        :items-per-page-options="POR_PAGINA"
      >
        <template #[`item.registrado`]="{ item }">
          <v-chip
            size="small"
            :color="!item.registrado ? 'error' : item.correo_enviado === false ? 'warning' : 'success'"
          >
            {{ !item.registrado ? "No registrado" : item.correo_enviado === false ? "Registrado, sin correo" : "Registrado" }}
          </v-chip>
        </template>
      </v-data-table>
      <v-btn
        class="text-none mt-4"
        variant="tonal"
        prepend-icon="mdi-upload"
        @click="otroArchivo"
      >
        Cargar otro archivo
      </v-btn>
    </template>
  </v-card>
</template>

<style scoped>
.lista {
  padding-left: 16px;
}
</style>
