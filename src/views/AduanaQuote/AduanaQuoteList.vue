<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import FolderTabs from "@/components/comun/FolderTabs.vue";
import AduanaQuoteList from "@/components/folderAduanaQuote/AduanaQuoteList.vue";
import { useAppStore } from "@/stores/app";

type ListTab = "all" | "pending_send" | "returned";

const TABS: { value: ListTab; title: string; subtitle: string; icon: string }[] = [
  { value: "all", title: "Todas las cotizaciones", subtitle: "Todos los registros del sistema", icon: "mdi-file-document-multiple-outline" },
  { value: "pending_send", title: "Solicitadas por Ventas", subtitle: "Pricing pendiente por cotizar - últimos 30 días", icon: "mdi-account-arrow-right-outline" },
  { value: "returned", title: "Observadas por Pricing", subtitle: "Solicitudes retornadas a Ventas para corregir o completar información", icon: "mdi-alert-circle-outline" },
];

const appStore = useAppStore();
const tab = ref<ListTab>("all");
const view = computed(() => (tab.value === "all" ? "" : tab.value));

onMounted(() => {
  appStore.mainTitle = "Cotizaciones de aduana";
});
</script>

<template>
  <div>
    <header class="list-header">
      <h1 class="list-header__title">
        <v-icon icon="mdi-clipboard-text-outline" />
        Cotizaciones de aduana
      </h1>
      <p class="list-header__note">
        <v-icon
          icon="mdi-information"
          size="16"
        />
        Listado de solicitudes de cotización y su comunicación interna entre Ventas y Pricing
      </p>
    </header>
    <FolderTabs
      v-model="tab"
      :items="TABS"
    />
    <v-container
      fluid
      class="pt-0"
    >
      <AduanaQuoteList
        :key="tab"
        :view="view"
      />
    </v-container>
  </div>
</template>

<style scoped>
.list-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin: 16px 16px 0;
}

.list-header__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 700;
}

.list-header__note {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 6px 12px;
  border-radius: 8px;
  background: #e8f1fb;
  color: #0d6fc4;
  font-size: 12px;
}
</style>
