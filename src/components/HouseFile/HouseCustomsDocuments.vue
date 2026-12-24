<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Swal from "sweetalert2";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { askAdminCredentials, PERMISOS_AUTORIZA } from "@/utils/adminCredentials";
import { notifySuccess } from "@/utils/request";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { dateLabel, stepDateTimeLabel } from "./houseTrackingFormat";
import {
  approveDocument,
  createDocument,
  deleteDocument,
  listDocuments,
  saveComment,
  unapproveDocument,
  uploadDocumentFile,
  type CustomsDocument,
} from "./houseCustomsApi";

// House > tab "Documentos de Aduana": cada documento con su archivo vigente, historial de archivos y aprobación.
// Un documento aprobado no se cambia: un administrador lo desaprueba (con su clave) y recién se sube el nuevo.
const props = defineProps<{ houseId: number; canEdit: boolean }>();
/** Documentos marcados para adjuntar al correo. */
const selected = defineModel<number[]>("selected", { default: () => [] });
const emit = defineEmits<{ loaded: [documents: CustomsDocument[]] }>();

const timeZone = computed(() => useBranchTimeZoneStore().timeZone);
const documents = ref<CustomsDocument[]>([]);
const loading = ref(false);
const loadError = ref("");
/** Aviso de lo que se está haciendo (subir, aprobar…), sobre la tabla. */
const busy = ref("");
const comments = ref<Record<number, string>>({});

const isApproved = (doc: CustomsDocument) => Boolean(doc.approved_at);
/** El archivo vigente fue desaprobado: falta subir el nuevo. */
const isUnapproved = (doc: CustomsDocument) => Boolean(doc.history[0]?.unapproved_at);

async function load() {
  loading.value = true;
  const response = await listDocuments(props.houseId);
  loading.value = false;
  if (!response.estadoflag) {
    loadError.value = response.mensaje;
    return;
  }
  loadError.value = "";
  documents.value = response.data;
  comments.value = Object.fromEntries(response.data.map((doc) => [doc.id, doc.comment]));
  // quita de los adjuntos lo que ya no tiene archivo
  const withFile = new Set(response.data.filter((doc) => doc.file_id).map((doc) => doc.id));
  selected.value = selected.value.filter((id) => withFile.has(id));
  emit("loaded", response.data);
}

async function run(message: string, action: () => Promise<{ estadoflag: boolean; mensaje: string }>) {
  busy.value = message;
  const response = await action();
  busy.value = "";
  if (!response.estadoflag) {
    void Swal.fire({ icon: "warning", text: response.mensaje });
    return false;
  }
  if (response.mensaje) void notifySuccess(response.mensaje);
  await load();
  return true;
}

// ---- subir archivo ----
const fileInput = ref<HTMLInputElement | null>(null);
const uploadTarget = ref<CustomsDocument | null>(null);

function pickFile(doc: CustomsDocument) {
  uploadTarget.value = doc;
  if (fileInput.value) {
    fileInput.value.value = "";
    fileInput.value.click();
  }
}

async function fileChosen(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  const doc = uploadTarget.value;
  if (!file || !doc) return;
  if (isApproved(doc)) {
    const admin = await askAdminCredentials(
      `«${doc.name}» ya está aprobado. Para subir otro archivo, un administrador debe desaprobarlo. El archivo anterior queda en el historial.`,
      PERMISOS_AUTORIZA.houseEditar
    );
    if (!admin) return;
    busy.value = `Desaprobando «${doc.name}»…`;
    const unapproved = await unapproveDocument(props.houseId, doc.id, admin);
    busy.value = "";
    if (!unapproved.estadoflag) {
      void Swal.fire({ icon: "warning", text: unapproved.mensaje });
      return;
    }
  }
  const uploaded = await run(`Subiendo el archivo de «${doc.name}»…`, () => uploadDocumentFile(props.houseId, doc.id, file));
  if (uploaded && !selected.value.includes(doc.id)) selected.value = [...selected.value, doc.id];
}

// ---- aprobar / desaprobar ----
function approve(doc: CustomsDocument) {
  void run(`Aprobando «${doc.name}»…`, () => approveDocument(props.houseId, doc.id));
}

async function unapprove(doc: CustomsDocument) {
  const admin = await askAdminCredentials(
    `Vas a desaprobar «${doc.name}». Después podrás subir el archivo nuevo; el actual queda en el historial.`,
    PERMISOS_AUTORIZA.houseEditar
  );
  if (!admin) return;
  void run(`Desaprobando «${doc.name}»…`, () => unapproveDocument(props.houseId, doc.id, admin));
}

// ---- comentario ----
async function commentBlur(doc: CustomsDocument) {
  const comment = (comments.value[doc.id] ?? "").trim();
  if (comment === doc.comment) return;
  const response = await saveComment(props.houseId, doc.id, comment);
  if (!response.estadoflag) {
    void Swal.fire({ icon: "warning", text: response.mensaje });
    comments.value[doc.id] = doc.comment;
    return;
  }
  doc.comment = comment;
}

// ---- crear / quitar documento ----
async function addDocument() {
  const { value: name } = await Swal.fire<string>({
    title: "Crear otro documento",
    input: "text",
    inputLabel: "Nombre del documento",
    inputPlaceholder: "Ej.: Póliza de seguro",
    inputAttributes: { maxlength: "120" },
    showCancelButton: true,
    confirmButtonText: "Crear documento",
    cancelButtonText: "Cancelar",
    inputValidator: (value) => (value.trim() ? null : "Escribe el nombre del documento."),
  });
  if (!name) return;
  void run(`Creando «${name.trim()}»…`, () => createDocument(props.houseId, name.trim()));
}

async function removeDocument(doc: CustomsDocument) {
  const answer = await Swal.fire({
    icon: "question",
    text: `¿Quitar «${doc.name}» de la lista?`,
    showCancelButton: true,
    confirmButtonText: "Sí, quitar",
    cancelButtonText: "No",
  });
  if (answer.isConfirmed) void run(`Quitando «${doc.name}»…`, () => deleteDocument(props.houseId, doc.id));
}

// ---- historial ----
const historyDoc = ref<CustomsDocument | null>(null);
const historyOpen = computed({
  get: () => Boolean(historyDoc.value),
  set: (open) => {
    if (!open) historyDoc.value = null;
  },
});

function toggleSelected(doc: CustomsDocument, value: boolean | null) {
  selected.value = value ? [...selected.value, doc.id] : selected.value.filter((id) => id !== doc.id);
}

watch(() => props.houseId, load);
onMounted(load);
defineExpose({ load });
</script>

<template>
  <section class="hcd">
    <header class="hcd__band">
      <h2>Documentos de Aduana</h2>
    </header>
    <div class="hcd__body">
      <v-alert
        v-if="loadError"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-3"
      >
        {{ loadError }}
        <template #append>
          <v-btn
            variant="text"
            size="small"
            @click="load"
          >
            Reintentar
          </v-btn>
        </template>
      </v-alert>
      <div class="hcd__table-wrap">
        <v-overlay
          :model-value="Boolean(busy) || (loading && !documents.length)"
          contained
          persistent
          class="align-center justify-center"
        >
          <div class="hcd__busy">
            <v-progress-circular
              indeterminate
              color="primary"
              size="28"
            />
            <span>{{ busy || "Cargando los documentos de aduana…" }}</span>
          </div>
        </v-overlay>
        <table class="hcd__table">
          <thead>
            <tr>
              <th class="hcd__c-check">
                Adjuntar
              </th>
              <th>Fecha de subida</th>
              <th>Documento</th>
              <th class="text-center">
                Subir
              </th>
              <th class="text-center">
                Ver
              </th>
              <th class="text-center">
                Historial
              </th>
              <th>Comentarios</th>
              <th class="text-center">
                Aprobación
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="doc in documents"
              :key="doc.id"
            >
              <td
                class="hcd__c-check"
                data-label="Adjuntar"
              >
                <v-checkbox-btn
                  :model-value="selected.includes(doc.id)"
                  :disabled="!doc.file_id"
                  :aria-label="`Adjuntar ${doc.name} al correo`"
                  color="primary"
                  @update:model-value="toggleSelected(doc, $event)"
                />
              </td>
              <td
                data-label="Fecha de subida"
                class="hcd__date"
              >
                {{ doc.uploaded_at ? dateLabel(doc.uploaded_at, timeZone) : "–" }}
              </td>
              <td
                data-label="Documento"
                class="hcd__name"
              >
                {{ doc.name }}
                <v-btn
                  v-if="canEdit && !doc.is_default && !doc.history.length"
                  icon="mdi-close"
                  size="x-small"
                  variant="text"
                  color="error"
                  :aria-label="`Quitar ${doc.name}`"
                  title="Quitar este documento"
                  @click="removeDocument(doc)"
                />
              </td>
              <td
                data-label="Subir"
                class="text-center"
              >
                <v-btn
                  variant="outlined"
                  color="primary"
                  size="small"
                  :disabled="!canEdit"
                  :title="isApproved(doc) ? 'Está aprobado: para cambiarlo se pide la clave de un administrador' : 'Subir archivo'"
                  :aria-label="`Subir archivo de ${doc.name}`"
                  @click="pickFile(doc)"
                >
                  <v-icon>{{ isApproved(doc) ? "mdi-upload-lock-outline" : "mdi-upload" }}</v-icon>
                </v-btn>
              </td>
              <td
                data-label="Ver"
                class="text-center"
              >
                <v-btn
                  variant="outlined"
                  color="primary"
                  size="small"
                  prepend-icon="mdi-eye-outline"
                  :disabled="!doc.file_url"
                  :title="doc.file_name ?? 'Aún no se sube el archivo'"
                  @click="abrirArchivo(doc.file_url, doc.file_name)"
                >
                  Ver
                </v-btn>
              </td>
              <td
                data-label="Historial"
                class="text-center"
              >
                <v-btn
                  variant="text"
                  color="primary"
                  size="small"
                  prepend-icon="mdi-history"
                  :disabled="!doc.history.length"
                  @click="historyDoc = doc"
                >
                  {{ doc.history.length }}
                </v-btn>
              </td>
              <td
                data-label="Comentarios"
                class="hcd__comment"
              >
                <v-text-field
                  v-model="comments[doc.id]"
                  density="compact"
                  variant="outlined"
                  hide-details
                  maxlength="500"
                  placeholder="Escribe un comentario"
                  :readonly="!canEdit"
                  :aria-label="`Comentario de ${doc.name}`"
                  @blur="commentBlur(doc)"
                  @keyup.enter="commentBlur(doc)"
                />
              </td>
              <td
                data-label="Aprobación"
                class="hcd__approval"
              >
                <div
                  v-if="isApproved(doc)"
                  class="hcd__approved"
                >
                  <v-chip
                    color="success"
                    variant="tonal"
                    size="small"
                    prepend-icon="mdi-check"
                  >
                    Aprobado
                  </v-chip>
                  <span class="hcd__who">{{ doc.approved_by || "—" }} | {{ dateLabel(doc.approved_at, timeZone) }}</span>
                  <v-btn
                    v-if="canEdit"
                    icon="mdi-lock-open-variant-outline"
                    size="x-small"
                    variant="text"
                    color="warning"
                    title="Desaprobar (clave de administrador)"
                    :aria-label="`Desaprobar ${doc.name}`"
                    @click="unapprove(doc)"
                  />
                </div>
                <v-chip
                  v-else-if="isUnapproved(doc)"
                  color="warning"
                  variant="tonal"
                  size="small"
                  prepend-icon="mdi-alert-outline"
                >
                  Desaprobado: sube el archivo nuevo
                </v-chip>
                <v-btn
                  v-else
                  variant="outlined"
                  color="primary"
                  size="small"
                  class="hcd__approve"
                  :disabled="!canEdit || !doc.file_id"
                  :title="doc.file_id ? 'Aprobar el archivo actual' : 'Sube el archivo antes de aprobarlo'"
                  @click="approve(doc)"
                >
                  Aprobar
                </v-btn>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <v-btn
        v-if="canEdit"
        color="primary"
        variant="flat"
        prepend-icon="mdi-plus"
        class="mt-3"
        @click="addDocument"
      >
        Crear otro documento
      </v-btn>
    </div>

    <input
      ref="fileInput"
      type="file"
      class="d-none"
      aria-hidden="true"
      @change="fileChosen"
    >

    <v-dialog
      v-model="historyOpen"
      max-width="860"
      scrollable
    >
      <v-card v-if="historyDoc">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon color="primary">
            mdi-history
          </v-icon>
          Historial de «{{ historyDoc.name }}»
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Cerrar"
            @click="historyDoc = null"
          />
        </v-card-title>
        <v-card-text>
          <v-table density="comfortable">
            <thead>
              <tr>
                <th>#</th>
                <th>Archivo</th>
                <th>Subido</th>
                <th>Estado</th>
                <th class="text-center">
                  Ver
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(file, index) in historyDoc.history"
                :key="file.id"
              >
                <td>{{ historyDoc.history.length - index }}</td>
                <td class="hcd__file">
                  {{ file.name }}
                  <v-chip
                    v-if="index === 0"
                    size="x-small"
                    color="primary"
                    variant="tonal"
                    class="ml-1"
                  >
                    Actual
                  </v-chip>
                </td>
                <td>
                  {{ stepDateTimeLabel(file.uploaded_at, timeZone) }}
                  <div class="text-medium-emphasis">
                    {{ file.uploaded_by || "—" }}
                  </div>
                </td>
                <td>
                  <div
                    v-if="file.approved_at"
                    class="text-success"
                  >
                    Aprobado por {{ file.approved_by || "—" }} · {{ stepDateTimeLabel(file.approved_at, timeZone) }}
                  </div>
                  <div
                    v-if="file.unapproved_at"
                    class="text-warning"
                  >
                    Desaprobado con clave de {{ file.unapproved_admin || "—" }} · {{ stepDateTimeLabel(file.unapproved_at, timeZone) }}
                  </div>
                  <div
                    v-if="!file.approved_at"
                    class="text-medium-emphasis"
                  >
                    {{ index === 0 ? "Pendiente de aprobación" : "Reemplazado sin aprobar" }}
                  </div>
                </td>
                <td class="text-center">
                  <v-btn
                    variant="outlined"
                    color="primary"
                    size="small"
                    prepend-icon="mdi-eye-outline"
                    @click="abrirArchivo(file.url, file.name)"
                  >
                    Ver
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
      </v-card>
    </v-dialog>
  </section>
</template>

<style scoped>
.hcd {
  overflow: hidden;
  border: 1px solid #dde4ee;
  border-radius: 10px;
  background: #fff;
}
.hcd__band {
  padding: 12px 16px;
  background: #e4e9f0;
}
.hcd__band h2 {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  text-transform: uppercase;
  color: #1f2a37;
}
.hcd__body {
  padding: 12px 14px 16px;
}
.hcd__table-wrap {
  position: relative;
  min-height: 120px;
  overflow-x: auto;
  border: 1px solid #e3e9f2;
  border-radius: 8px;
}
.hcd__busy {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  border-radius: 12px;
  background: #fff;
  font-weight: 700;
  box-shadow: 0 6px 20px rgb(13 24 54 / 18%);
}
.hcd__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92rem;
}
.hcd__table th {
  padding: 10px 8px;
  background: #eef2f7;
  font-weight: 800;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
  color: #1f2a37;
}
.hcd__table td {
  padding: 6px 8px;
  border-top: 1px solid #edf1f6;
  vertical-align: middle;
}
.hcd__table tbody tr:nth-child(even) {
  background: #fafbfd;
}
.hcd__c-check {
  width: 70px;
  text-align: center !important;
}
.hcd__date {
  white-space: nowrap;
}
.hcd__name {
  font-weight: 700;
  min-width: 180px;
}
.hcd__comment {
  min-width: 240px;
}
.hcd__approval {
  min-width: 260px;
  text-align: center;
}
.hcd__approved {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.hcd__who {
  font-size: 0.85rem;
  white-space: nowrap;
}
.hcd__approve {
  min-width: 130px;
}
.hcd__file {
  overflow-wrap: anywhere;
}
/* celular / tablet: cada documento en tarjeta con su etiqueta */
@media (max-width: 959px) {
  .hcd__table thead {
    display: none;
  }
  .hcd__table tr {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 10px;
    padding: 10px;
    border-top: 1px solid #e3e9f2;
  }
  .hcd__table td {
    border: 0;
    text-align: left !important;
  }
  .hcd__table td::before {
    content: attr(data-label);
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    color: #5b6b86;
  }
  .hcd__name,
  .hcd__comment,
  .hcd__approval {
    grid-column: 1 / -1;
  }
  .hcd__approved {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
}
</style>
