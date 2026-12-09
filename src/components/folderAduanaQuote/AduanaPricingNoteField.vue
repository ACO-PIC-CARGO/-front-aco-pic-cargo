<script setup lang="ts">
import { storeToRefs } from "pinia";
import colors from "vuetify/util/colors";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";

const { pricingNotes, readonly } = storeToRefs(useAduanaQuoteStore());
</script>

<template>
  <section
    v-if="!readonly || pricingNotes"
    class="pricing-note"
    aria-labelledby="pricing-note-title"
  >
    <v-sheet
      class="pricing-note__banner"
      color="orange-lighten-5"
      rounded="lg"
      border="md"
      :style="{ borderColor: colors.orange.darken2 }"
    >
      <v-icon
        icon="mdi-alert"
        color="orange-darken-2"
        class="pricing-note__icon"
      />
      <span
        class="pricing-note__divider"
        aria-hidden="true"
      />
      <h2
        id="pricing-note-title"
        class="pricing-note__title text-red-darken-4"
      >
        NOTAS A PRICING
      </h2>
    </v-sheet>
    <p
      v-if="readonly"
      class="pricing-note__body pricing-note__saved"
    >
      {{ pricingNotes }}
    </p>
    <div
      v-else
      class="pricing-note__body"
    >
      <label
        for="pricing-note-input"
        class="d-sr-only"
      >Notas a Pricing</label>
      <v-textarea
        id="pricing-note-input"
        v-model="pricingNotes"
        placeholder="Escribe lo que Pricing debe saber de esta cotización. Se guarda con la cotización y es el primer mensaje de la comunicación interna."
        variant="outlined"
        rows="3"
        maxlength="2000"
        auto-grow
        hide-details
      />
    </div>
  </section>
</template>

<style scoped>
.pricing-note {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.pricing-note__banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  width: 100%;
  padding: 12px 16px;
}

.pricing-note__icon {
  font-size: 48px;
}

.pricing-note__divider {
  align-self: stretch;
  width: 2px;
  margin: 4px 0;
  background: rgba(var(--v-theme-on-surface), 0.25);
}

.pricing-note__title {
  margin: 0;
  font-size: 2.25rem;
  font-weight: 800;
  line-height: 1.2;
}

.pricing-note__body {
  width: 100%;
  max-width: 760px;
  margin: 0;
}

.pricing-note__saved {
  padding: 12px 16px;
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 4px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 599px) {
  .pricing-note__banner {
    gap: 12px;
  }

  .pricing-note__icon {
    font-size: 32px;
  }

  .pricing-note__title {
    font-size: 1.5rem;
  }
}
</style>
