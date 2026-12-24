<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Swal from "sweetalert2";
import { notifySuccess } from "@/utils/request";
import {
  fillPlaceholders,
  listTemplates,
  sendEmail,
  type CustomsDocument,
  type CustomsEmailTemplate,
  type CustomsPlaceholders,
} from "./houseCustomsApi";

// Correo a la sucursal de aduana: se arma con una plantilla y adjunta los documentos marcados en la tabla.
const props = defineProps<{
  houseId: number;
  canEdit: boolean;
  documents: CustomsDocument[];
  placeholders: CustomsPlaceholders;
}>();
const selected = defineModel<number[]>("selected", { default: () => [] });

const templates = ref<CustomsEmailTemplate[]>([]);
const templateKey = ref<string | null>(null);
const loadingTemplates = ref(false);
const sending = ref(false);
const form = ref({ to: "", cc: "", subject: "", message: "" });

const keyOf = (template: CustomsEmailTemplate) => String(template.id ?? "default");
const attachments = computed(() => props.documents.filter((doc) => selected.value.includes(doc.id)));

function applyTemplate(key: string | null) {
  templateKey.value = key;
  const template = templates.value.find((t) => keyOf(t) === key);
  if (!template) return;
  form.value = {
    to: template.to_emails,
    cc: template.cc_emails,
    subject: fillPlaceholders(template.subject, props.placeholders),
    message: fillPlaceholders(template.body, props.placeholders),
  };
}

async function loadTemplates(keepKey: string | null = templateKey.value) {
  loadingTemplates.value = true;
  const response = await listTemplates();
  loadingTemplates.value = false;
  if (!response.estadoflag) {
    void Swal.fire({ icon: "warning", text: response.mensaje });
    return;
  }
  templates.value = response.data;
  const first = response.data[0];
  const key = response.data.some((t) => keyOf(t) === keepKey) ? keepKey : first ? keyOf(first) : null;
  applyTemplate(key);
}

function removeAttachment(id: number) {
  selected.value = selected.value.filter((value) => value !== id);
}

async function send() {
  if (!attachments.value.length) {
    const answer = await Swal.fire({
      icon: "question",
      text: "No marcaste documentos para adjuntar. ¿Enviar el correo sin adjuntos?",
      showCancelButton: true,
      confirmButtonText: "Sí, enviar",
      cancelButtonText: "No",
    });
    if (!answer.isConfirmed) return;
  }
  sending.value = true;
  const response = await sendEmail(props.houseId, { ...form.value, document_ids: selected.value });
  sending.value = false;
  if (!response.estadoflag) {
    void Swal.fire({ icon: "warning", text: response.mensaje });
    return;
  }
  void notifySuccess(response.mensaje);
}

onMounted(() => loadTemplates(null));
</script>

<template>
  <section class="hce">
    <header class="hce__band">
      <h2>Correo a sucursal de aduana</h2>
    </header>
    <div class="hce__body">
      <label
        class="hce__label"
        for="hce-template"
      >Plantilla de correo</label>
      <v-autocomplete
        id="hce-template"
        :model-value="templateKey"
        :items="templates"
        :item-title="(t: CustomsEmailTemplate) => t.name"
        :item-value="keyOf"
        :loading="loadingTemplates"
        :placeholder="loadingTemplates ? 'Cargando plantillas…' : 'Elige una plantilla'"
        no-data-text="No hay plantillas"
        density="compact"
        variant="outlined"
        hide-details
        @update:model-value="applyTemplate"
      />

      <label
        class="hce__label"
        for="hce-to"
      >Para</label>
      <div class="hce__pair">
        <v-text-field
          id="hce-to"
          v-model="form.to"
          density="compact"
          variant="outlined"
          hide-details
          placeholder="aduana-sucursal@empresa.com"
          :title="'Varios correos separados por coma'"
        />
        <label
          class="hce__label hce__label--inline"
          for="hce-cc"
        >CC</label>
        <v-text-field
          id="hce-cc"
          v-model="form.cc"
          density="compact"
          variant="outlined"
          hide-details
          placeholder="operaciones@empresa.com"
          :title="'Varios correos separados por coma'"
        />
      </div>

      <label
        class="hce__label"
        for="hce-subject"
      >Asunto</label>
      <v-text-field
        id="hce-subject"
        v-model="form.subject"
        density="compact"
        variant="outlined"
        hide-details
        maxlength="250"
      />

      <label
        class="hce__label"
        for="hce-message"
      >Mensaje</label>
      <v-textarea
        id="hce-message"
        v-model="form.message"
        density="compact"
        variant="outlined"
        hide-details
        rows="4"
        auto-grow
      />

      <span class="hce__label">Adjuntos</span>
      <div class="hce__files">
        <v-icon
          size="18"
          class="mr-1"
        >
          mdi-paperclip
        </v-icon>
        <template v-if="attachments.length">
          <v-chip
            v-for="doc in attachments"
            :key="doc.id"
            size="small"
            variant="tonal"
            color="primary"
            :closable="canEdit"
            @click:close="removeAttachment(doc.id)"
          >
            {{ doc.name }}
          </v-chip>
        </template>
        <span
          v-else
          class="text-medium-emphasis"
        >Marca en la tabla los documentos que quieres adjuntar.</span>
      </div>

      <span />
      <div>
        <v-btn
          color="primary"
          variant="flat"
          prepend-icon="mdi-send"
          :loading="sending"
          :disabled="!canEdit"
          @click="send"
        >
          Enviar correo
        </v-btn>
        <span
          v-if="sending"
          class="ml-3 text-body-medium"
        >Enviando el correo con {{ attachments.length }} adjunto(s)…</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hce {
  overflow: hidden;
  border: 1px solid #dde4ee;
  border-radius: 10px;
  background: #fff;
}
.hce__band {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: #e4e9f0;
}
.hce__band h2 {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  text-transform: uppercase;
  color: #1f2a37;
}
.hce__body {
  display: grid;
  grid-template-columns: 150px 1fr;
  align-items: center;
  gap: 10px 14px;
  padding: 14px 16px 18px;
}
.hce__label {
  font-weight: 700;
  color: #1f2a37;
}
.hce__pair {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 14px;
}
.hce__label--inline {
  padding: 0 6px;
}
.hce__files {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid #e3e9f2;
  border-radius: 6px;
  background: #f5f7fa;
}
@media (max-width: 759px) {
  .hce__body {
    grid-template-columns: 1fr;
  }
  .hce__pair {
    grid-template-columns: 1fr;
  }
}
</style>
