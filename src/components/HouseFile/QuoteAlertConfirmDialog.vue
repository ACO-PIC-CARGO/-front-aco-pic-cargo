<script setup lang="ts">
// Confirmación "¿Desea verificar?" antes de marcar una alerta. Es un v-dialog para quedar encima del modal
// de alertas (un Swal quedaría detrás del overlay de Vuetify).
defineProps<{ title: string | null; detail?: string | null }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <v-dialog
    :model-value="title !== null"
    max-width="400"
    @update:model-value="(value: boolean) => !value && emit('cancel')"
  >
    <v-card class="pa-2">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon
          icon="mdi-help-circle-outline"
          color="green-darken-3"
        />
        ¿Desea verificar?
      </v-card-title>
      <v-card-text>
        Se marcará <b>{{ title }}</b><template v-if="detail">
          de <b>{{ detail }}</b>
        </template> como verificado y esta alerta dejará de mostrarse.
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          variant="text"
          @click="emit('cancel')"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="green-darken-3"
          variant="flat"
          prepend-icon="mdi-check"
          @click="emit('confirm')"
        >
          Sí, verificar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
