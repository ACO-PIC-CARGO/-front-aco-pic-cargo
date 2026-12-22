<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef } from "vue";
import { useEntitiesStore } from "@/stores/entities";
import { useProveedorStore } from "@/stores/proveedor";
import { aduanaNotice } from "@/utils/aduanaNotice";

const NuevoProveedorComponent = defineAsyncComponent(
  () => import("@/components/folderEntities/Proveedor/NuevoProveedorComponent.vue"),
);

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ select: [provider: { id: number; name: string }] }>();

const entitiesStore = useEntitiesStore();
const proveedorStore = useProveedorStore();
const saving = shallowRef(false);
const canSave = computed(() => {
  const { nombrecompleto, id_tipoproveedor, id_tipotransaccion, id_pais } = entitiesStore.proveedor;
  return Boolean(nombrecompleto && id_tipoproveedor && id_tipotransaccion && id_pais);
});

async function select(id: number) {
  await proveedorStore.obtenerProveedorPricing({ id: String(id), search: null });
  const name = proveedorStore.lstProveedores.find((item) => String(item.id) === String(id))?.namelong;
  emit("select", { id: Number(id), name: name ?? entitiesStore.proveedor.nombrecompleto ?? "" });
  open.value = false;
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    const answer = await entitiesStore.guardarProveedor();
    const id = answer.estadoflag ? answer.data?.[0]?.id_entitie : null;
    if (id) await select(Number(id));
    else aduanaNotice("failure", { title: "No se guardó el proveedor", text: answer.mensaje || "Revisa sus datos e intenta de nuevo." });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="80%"
  >
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap">
        Ficha de Proveedores
        <v-spacer />
        <v-btn
          variant="text"
          icon
          color="red"
          aria-label="Cerrar"
          @click="open = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text>
        <NuevoProveedorComponent
          is-pricing
          @guardar-proveedor-existe="select"
        />
      </v-card-text>
      <v-card-actions>
        <v-btn
          v-if="canSave"
          color="success"
          :loading="saving"
          @click="save"
        >
          Guardar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
