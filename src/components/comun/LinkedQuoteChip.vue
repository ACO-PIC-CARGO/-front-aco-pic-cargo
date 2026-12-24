<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";

/** The quote that created this one, or the one it created; without `to` it is only named. */
defineProps<{ label: string; to?: RouteLocationRaw }>();
</script>

<template>
  <v-chip
    size="large"
    color="indigo"
    variant="flat"
    class="font-weight-bold"
    prepend-icon="mdi-open-in-new"
    :to="to"
    :target="to ? '_blank' : undefined"
  >
    {{ label }}
  </v-chip>
</template>
