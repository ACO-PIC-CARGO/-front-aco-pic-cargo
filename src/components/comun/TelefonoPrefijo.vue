<script setup lang="ts">
import { computed } from "vue";
import type { Pais } from "@/types/catalogos";
import { digitosPrefijo } from "./telefonoPais";

// The country code of a phone shown as a fixed box: flag + "+86". Not editable: it follows the entity's country.
const props = withDefaults(defineProps<{ pais?: Pais; grande?: boolean }>(), { pais: undefined, grande: false });

const codigo = computed(() => digitosPrefijo(props.pais?.phoneprefix));
const flag = computed(() =>
  props.pais?.codigo_iso ? `https://flagcdn.com/w40/${props.pais.codigo_iso.toLowerCase()}.png` : "",
);
</script>

<template>
  <span
    class="tel-prefijo"
    :class="{ 'tel-prefijo--grande': grande }"
    :title="pais?.name"
  >
    <img
      v-if="flag"
      :src="flag"
      :alt="pais?.name ?? ''"
      class="tel-prefijo__flag"
    >
    <span>{{ codigo ? `+${codigo}` : "+" }}</span>
  </span>
</template>

<style scoped>
.tel-prefijo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 1px solid rgba(26, 95, 208, 0.25);
  border-radius: 8px;
  background: #f4f8ff;
  font-weight: 600;
  white-space: nowrap;
  line-height: 1.4;
}
.tel-prefijo--grande {
  gap: 10px;
  height: 40px;
  padding: 0 14px;
  border-color: rgba(0, 0, 0, 0.38);
  border-radius: 4px;
  background: transparent;
}
.tel-prefijo__flag {
  width: 22px;
  height: 15px;
  object-fit: cover;
  border-radius: 2px;
}
</style>
