<script setup lang="ts">
import { computed } from "vue";
import type { SoportePagoAviso } from "./soportePagoAviso";

// Aviso al aprobar una cotización: "Nuevo Expediente Creado" (EXP_CREADO) o "Nuevo Embarque de Tráfico" (EXP_TRAFICO).
// Ver más tarde: vuelve a salir a las 4 horas (no al abrir otra pestaña); Ya lo estoy gestionando: guarda fecha y usuario y lleva al expediente.
const props = defineProps<{ aviso: SoportePagoAviso; pendientes: number; confirmando?: boolean }>();
const emit = defineEmits<{ despues: []; instructivo: []; gestionando: [] }>();

const trafico = computed(() => props.aviso.tipo === "EXP_TRAFICO");
const datos = computed(() => props.aviso.datos ?? {});
const filas = computed(() => [
  { icono: "mdi-file-document-outline", label: "Expediente", valor: datos.value.expediente || props.aviso.expediente || "—", tipo: "codigo" },
  { icono: "mdi-account-group-outline", label: "Cliente", valor: datos.value.cliente || props.aviso.cliente || "—", tipo: "texto" },
  { icono: "mdi-account-tie-outline", label: "Vendedor", valor: datos.value.vendedor || "—", tipo: "texto" },
  { icono: "mdi-swap-horizontal", label: "Sentido", valor: datos.value.sentido || "—", tipo: "texto" },
  { icono: "mdi-ferry", label: "Tipo de embarque", valor: datos.value.embarque || "—", tipo: datos.value.embarque ? "chip" : "texto" },
  { icono: "mdi-account-multiple-outline", label: "Subtipo", valor: datos.value.subtipo || "—", tipo: datos.value.subtipo ? "chip" : "texto" },
]);
const puedeVerInstructivo = computed(() => !!datos.value.id_quote);
</script>

<template>
  <article
    class="exn"
    :class="{ 'exn--trafico': trafico }"
    role="alertdialog"
    aria-labelledby="exn-titulo"
  >
    <header class="exn__head">
      <span
        class="exn__icono"
        aria-hidden="true"
      >
        <v-icon size="56">{{ trafico ? "mdi-ferry" : "mdi-folder-text-outline" }}</v-icon>
        <span class="exn__insignia">
          <v-icon size="22">{{ trafico ? "mdi-check-bold" : "mdi-plus-thick" }}</v-icon>
        </span>
      </span>
      <span class="exn__sep" />
      <div class="exn__titulos">
        <span class="exn__nuevo">Nuevo</span>
        <h2
          id="exn-titulo"
          class="exn__titulo"
        >
          <template v-if="trafico">
            Embarque de <span class="exn__marca">Tráfico</span>
          </template>
          <span
            v-else
            class="exn__marca"
          >Expediente Creado</span>
        </h2>
      </div>
      <span
        v-if="pendientes > 1"
        class="exn__contador"
        :title="`${pendientes} avisos pendientes de ${trafico ? 'Tráfico' : 'expedientes creados'}`"
      >1 / {{ pendientes }}</span>
      <v-btn
        icon="mdi-close"
        variant="flat"
        class="exn__cerrar"
        aria-label="Cerrar (ver más tarde)"
        @click="emit('despues')"
      />
    </header>

    <dl class="exn__tabla">
      <div
        v-for="fila in filas"
        :key="fila.label"
        class="exn__fila"
      >
        <dt>
          <v-icon size="26">
            {{ fila.icono }}
          </v-icon>
          {{ fila.label }}
        </dt>
        <dd>
          <span
            v-if="fila.tipo === 'codigo'"
            class="exn__codigo"
          >{{ fila.valor }}</span>
          <span
            v-else-if="fila.tipo === 'chip'"
            class="exn__chip"
          >{{ fila.valor }}</span>
          <template v-else>
            {{ fila.valor }}
          </template>
        </dd>
      </div>
    </dl>

    <footer class="exn__pie">
      <v-btn
        variant="outlined"
        size="x-large"
        block
        prepend-icon="mdi-clock-outline"
        class="exn__btn"
        @click="emit('despues')"
      >
        Ver más tarde
      </v-btn>
      <v-btn
        variant="outlined"
        size="x-large"
        block
        prepend-icon="mdi-file-document-outline"
        class="exn__btn"
        :disabled="!puedeVerInstructivo"
        @click="emit('instructivo')"
      >
        Ver instructivo
      </v-btn>
      <v-btn
        variant="outlined"
        size="x-large"
        block
        prepend-icon="mdi-check-circle-outline"
        class="exn__btn"
        :loading="confirmando"
        @click="emit('gestionando')"
      >
        Ya lo estoy gestionando
      </v-btn>
    </footer>
  </article>
</template>

<style scoped>
.exn {
  --exn-acento: #1f73e8;
  overflow: hidden;
  padding: 10px 10px 22px;
  background: #ffffff;
  border-radius: 26px;
  box-shadow: 0 24px 60px rgba(18, 48, 107, 0.3);
}
.exn--trafico {
  --exn-acento: #1aa34a;
}
.exn__head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 18px 20px 20px 26px;
  background: linear-gradient(100deg, #eaf3ff 0%, #dbe9ff 60%, #c9defd 100%);
  border-radius: 20px;
}
.exn__icono {
  position: relative;
  display: inline-flex;
  color: #1f73e8;
}
.exn__insignia {
  position: absolute;
  right: -8px;
  bottom: -6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: #ffffff;
  background: var(--exn-acento);
  border: 3px solid #ffffff;
  border-radius: 50%;
}
.exn__sep {
  align-self: stretch;
  width: 3px;
  margin: 6px 0;
  background: #1f73e8;
  border-radius: 2px;
}
.exn__titulos {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}
.exn__nuevo {
  padding: 2px 16px;
  font-size: 20px;
  font-weight: 800;
  color: #ffffff;
  background: #1f73e8;
  border-radius: 999px;
}
.exn__titulo {
  margin: 2px 0 0;
  font-size: 32px;
  font-weight: 900;
  line-height: 1.15;
  color: #0f1f3d;
}
.exn__marca {
  text-decoration: underline;
  text-decoration-color: var(--exn-acento);
  text-decoration-thickness: 4px;
  text-underline-offset: 8px;
}
.exn--trafico .exn__marca {
  color: var(--exn-acento);
}
.exn__contador {
  align-self: flex-start;
  padding: 2px 10px;
  font-size: 13px;
  font-weight: 700;
  color: #1a4fb4;
  background: #ffffff;
  border-radius: 999px;
}
.exn__cerrar {
  align-self: flex-start;
  color: #0f1f3d !important;
  background: #c9dcf7 !important;
}
.exn__tabla {
  overflow: hidden;
  margin: 18px 16px 0;
  border: 2px solid #c9dcf7;
  border-radius: 16px;
}
.exn__fila {
  display: grid;
  grid-template-columns: minmax(170px, 44%) 1fr;
}
.exn__fila + .exn__fila {
  border-top: 1px solid #d3e2f7;
}
.exn__fila dt {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 18px;
  font-size: 17px;
  font-weight: 800;
  color: #0f1f3d;
  background: #e2eefd;
}
.exn__fila dt .v-icon {
  color: #1a4fb4;
}
.exn__fila dd {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 10px 18px;
  font-size: 17px;
  overflow-wrap: anywhere;
  color: #1f2a44;
  background: #f7faff;
}
.exn__codigo {
  padding: 4px 16px;
  font-size: 20px;
  font-weight: 900;
  color: #0f1f3d;
  background: #c9defd;
  border-radius: 999px;
}
.exn__chip {
  padding: 3px 16px;
  font-weight: 800;
  color: #1f2a44;
  background: #dfe0fb;
  border-radius: 999px;
}
.exn__pie {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 20px 16px 0;
}
.exn__btn {
  font-size: 19px !important;
  font-weight: 800 !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  color: #0f1f3d !important;
  border: 2px solid #12306b !important;
  border-radius: 14px !important;
}
.exn__btn:hover {
  background: #eef5ff;
}
@media (max-width: 600px) {
  .exn__head {
    gap: 12px;
    padding: 14px;
  }
  .exn__titulo {
    font-size: 22px;
  }
  .exn__nuevo {
    font-size: 15px;
  }
  .exn__fila {
    grid-template-columns: 1fr;
  }
  .exn__fila dt {
    padding-bottom: 6px;
  }
  .exn__btn {
    font-size: 16px !important;
  }
}
</style>
