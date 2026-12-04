<script setup lang="ts">
import { computed, toRef } from "vue";
import moment from "moment";
import { messageAuthor, messageRecipient, messageRoute } from "@/components/folderPricing/InternalCommunication/messageLabel";
import { usePermissions } from "@/composables/usePermissions";
import type { Id } from "@/types/aduanaQuote";
import type { SentAduanaQuoteMessage } from "./aduanaQuoteFlowApi";
import { useAduanaThread } from "./useAduanaThread";

const props = defineProps<{ quoteId: Id; readonly?: boolean; hideHeader?: boolean; collapsible?: boolean }>();
const emit = defineEmits<{ sent: [message: SentAduanaQuoteMessage & { body: string }]; collapse: [] }>();

const { can } = usePermissions();
const canWrite = can("aduanaQuoteList", "MODIFICAR") || can("aduanaQuoteNew", "NUEVO");
const writable = computed(() => canWrite && !props.readonly);

const { messages, draft, sending, errorText, count, canSend, send } = useAduanaThread(
  toRef(props, "quoteId"),
  (message) => emit("sent", message),
);
defineExpose({ count });

const formatDate = (value: string) => moment(value).format("DD/MM/YYYY HH:mm");
</script>

<template>
  <section
    class="aduana-thread"
    :class="{ 'aduana-thread--card': !hideHeader }"
  >
    <header
      v-if="!hideHeader"
      class="aduana-thread__header"
    >
      <v-icon
        icon="mdi-forum-outline"
        color="blue-darken-3"
      />
      <h3 class="text-title-small font-weight-bold flex-grow-1">
        Historial de comunicación interna
      </h3>
      <v-chip
        size="small"
        color="blue-darken-3"
        variant="tonal"
        class="flex-shrink-0"
      >
        {{ count === 1 ? "1 mensaje" : `${count} mensajes` }}
      </v-chip>
      <v-btn
        v-if="collapsible"
        icon="mdi-chevron-up"
        variant="text"
        size="small"
        aria-label="Ocultar el historial"
        @click="emit('collapse')"
      />
    </header>
    <div class="aduana-thread__body">
      <p
        v-if="!count && !errorText"
        class="text-body-medium text-medium-emphasis mb-2"
      >
        Todavía no hay mensajes. Escribe el primero para Pricing o Ventas.
      </p>
      <article
        v-for="message in messages"
        :key="message.id"
        class="aduana-thread__message"
      >
        <v-chip
          :color="message.direction === 'sales_to_pricing' ? 'blue-darken-2' : 'green-darken-2'"
          size="small"
          label
          class="aduana-thread__route font-weight-bold"
        >
          {{ messageRoute(message.direction) }}
        </v-chip>
        <div class="aduana-thread__people">
          <v-avatar
            color="blue-lighten-5"
            size="36"
          >
            <v-icon
              icon="mdi-account"
              color="blue-darken-2"
            />
          </v-avatar>
          <div>
            <div class="text-body-medium font-weight-bold">
              {{ messageAuthor(message) }}
            </div>
            <div class="text-body-small">
              Para: {{ messageRecipient(message) }}
            </div>
          </div>
        </div>
        <div class="aduana-thread__date text-body-medium">
          <v-icon
            icon="mdi-calendar-month-outline"
            size="18"
          />
          {{ formatDate(message.created_at) }}
        </div>
        <div class="aduana-thread__bubble text-body-medium">
          {{ message.body }}
        </div>
      </article>
      <v-alert
        v-if="errorText"
        type="error"
        variant="tonal"
        density="compact"
        class="my-2"
      >
        {{ errorText }}
      </v-alert>
      <div
        v-if="writable"
        class="aduana-thread__compose d-flex flex-wrap justify-end ga-3 align-center mt-3"
      >
        <v-textarea
          v-model="draft"
          aria-label="Nueva nota / respuesta"
          placeholder="Nueva nota / respuesta…"
          variant="outlined"
          density="compact"
          rows="1"
          maxlength="2000"
          auto-grow
          hide-details
        />
        <v-btn
          color="blue-darken-2"
          prepend-icon="mdi-send"
          :disabled="!canSend"
          :loading="sending"
          @click="send"
        >
          Enviar
        </v-btn>
      </div>
    </div>
  </section>
</template>

<style scoped>
.aduana-thread {
  container-type: inline-size;
}

.aduana-thread--card {
  border: 1px solid rgba(var(--v-theme-secondary), 0.35);
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  overflow: hidden;
}

.aduana-thread__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: rgba(var(--v-theme-primary), 0.08);
}

@container (max-width: 360px) {
  .aduana-thread__header {
    display: grid;
    grid-template-columns: auto 1fr auto;
    column-gap: 8px;
  }

  .aduana-thread__header .v-chip {
    grid-area: 2 / 2;
    justify-self: start;
  }
}

.aduana-thread--card .aduana-thread__body {
  padding: 4px 12px 12px;
}

.aduana-thread__message {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 8px 0;
  border-bottom: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.aduana-thread__route {
  justify-content: center;
  min-width: 132px;
}

.aduana-thread__people {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: min(240px, 100%);
  overflow-wrap: anywhere;
}

.aduana-thread__compose .v-textarea {
  min-width: 180px;
}

.aduana-thread__date {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 16px;
  border-left: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  white-space: nowrap;
}

.aduana-thread__bubble {
  flex: 1 1 280px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.05);
  white-space: pre-wrap;
}
</style>
