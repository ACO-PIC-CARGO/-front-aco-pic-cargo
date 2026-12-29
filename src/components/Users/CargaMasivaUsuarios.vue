<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import { readSheet } from "read-excel-file/browser";
import axios from "@/api/http";
import { request } from "@/utils/request";
import type { ApiResponse } from "@/types/api";
import {
  COLUMNAS,
  conError,
  enGrupos,
  matrizDeTexto,
  type CampoUsuario,
  type FilaUsuario,
  type ResultadoUsuario,
} from "./usersBulkLoad";

const URL_CARGA = `${import.meta.env.VITE_URL_MAIN}usuarios_carga_masiva`;
const POR_ENVIO = 10;

const router = useRouter();
const archivo = ref<File | null>(null);
const filas = ref<FilaUsuario[]>([]);
const resultados = ref<ResultadoUsuario[]>([]);
const lugares = shallowRef<number | null>(null);
const soloErrores = shallowRef(false);
const descargando = shallowRef(false);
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

const headers = [
  { title: "Fila", key: "fila", width: 70 },
  { title: "Revisión", key: "revision", sortable: false, minWidth: 260 },
  ...COLUMNAS.map(({ key, titulo }) => ({ title: titulo, key: `valores.${key}`, sortable: false, minWidth: 150 })),
];
const headersResultado = [
  { title: "Fila", key: "fila", width: 70 },
  { title: "Usuario", key: "correo" },
  { title: "Resultado", key: "registrado" },
  { title: "Detalle", key: "detalle", sortable: false },
];
const filasResultado = computed(() => {
  const correos = new Map(filas.value.map((fila) => [fila.fila, fila.valores.correo]));
  return resultados.value.map((r) => ({ ...r, correo: correos.get(r.fila) ?? "" }));
});

const textoCelda = (campo: CampoUsuario, valor: string) => {
  if (campo === "clave") return valor ? "••••••••" : "La crea el sistema";
  return valor || "—";
};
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
    const { data } = await axios.get<Blob>(`${URL_CARGA}/plantilla`, { responseType: "blob" });
    if (data.type.includes("json")) throw new Error((JSON.parse(await data.text()) as ApiResponse).mensaje);
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(data);
    enlace.download = "Formato_carga_usuarios.xlsx";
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
  proceso.value = "Validando los datos y los correos…";
  const respuesta = (await request<FilaUsuario>({ method: "post", url: `${URL_CARGA}/validar`, data: { matriz } })) as ApiResponse<
    FilaUsuario[]
  > & { lugares?: number | null };
  proceso.value = "";
  if (!respuesta.estadoflag) {
    archivo.value = null;
    Swal.fire({ icon: "warning", title: "Revisa el archivo", text: respuesta.mensaje });
    return;
  }
  filas.value = respuesta.data;
  lugares.value = respuesta.lugares ?? null;
}

function quitar(fila: FilaUsuario) {
  filas.value = filas.value.filter((item) => item !== fila);
  if (!conErrores.value.length) soloErrores.value = false;
}

async function registrar() {
  const porRegistrar = correctas.value;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Registrar ${plural(porRegistrar.length, "usuario", "usuarios")}?`,
    text: [
      "A cada uno le llegará un correo con su clave de acceso.",
      conErrores.value.length ? `${plural(conErrores.value.length, "fila con errores no se registrará", "filas con errores no se registrarán")}.` : "",
    ].join(" "),
    showCancelButton: true,
    confirmButtonText: "Sí, registrar",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;

  const hechos: ResultadoUsuario[] = [];
  for (const grupo of enGrupos(porRegistrar, POR_ENVIO)) {
    proceso.value = `Registrando usuarios: ${hechos.length} de ${porRegistrar.length}…`;
    avance.value = Math.round((hechos.length / porRegistrar.length) * 100);
    const respuesta = await request<ResultadoUsuario>({
      method: "post",
      url: URL_CARGA,
      data: { filas: grupo.map(({ fila, valores }) => ({ fila, valores })) },
    });
    hechos.push(
      ...(respuesta.estadoflag
        ? respuesta.data
        : grupo.map(({ fila }) => ({
            fila,
            registrado: false,
            correo_enviado: false,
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
          Carga masiva de usuarios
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
        @click="router.push({ name: 'listUser' })"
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
          {{ plural(correctas.length, "usuario listo", "usuarios listos") }}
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
          :disabled="!correctas.length || sinLugar || Boolean(proceso)"
          @click="registrar"
        >
          Registrar {{ plural(correctas.length, "usuario", "usuarios") }}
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
        text="Corrige las filas con errores en tu Excel y vuelve a subirlo, o registra solo las que están listas."
      />
      <v-data-table
        :headers="headers"
        :items="visibles"
        item-value="fila"
        density="comfortable"
        :items-per-page="25"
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
            <ul
              v-if="conError(item)"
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
          v-for="{ key } in COLUMNAS"
          :key="key"
          #[`item.valores.${key}`]="{ item }"
        >
          <span :class="{ 'text-error font-weight-bold': item.errores[key] }">{{ textoCelda(key, item.valores[key]) }}</span>
        </template>
      </v-data-table>
    </template>

    <template v-if="terminado">
      <v-alert
        :type="registrados === resultados.length ? 'success' : 'warning'"
        variant="tonal"
        class="mb-4"
        :text="`Registramos ${registrados} de ${plural(resultados.length, 'usuario', 'usuarios')}.`"
      />
      <v-data-table
        :headers="headersResultado"
        :items="filasResultado"
        item-value="fila"
        density="comfortable"
        :items-per-page="25"
      >
        <template #[`item.registrado`]="{ item }">
          <v-chip
            size="small"
            :color="!item.registrado ? 'error' : item.correo_enviado ? 'success' : 'warning'"
          >
            {{ !item.registrado ? "No registrado" : item.correo_enviado ? "Registrado" : "Registrado, sin correo" }}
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
