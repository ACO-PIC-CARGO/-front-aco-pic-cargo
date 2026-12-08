<script setup lang="ts">
import { computed } from "vue";
import type { AvisoExpedienteDatos } from "@/components/folderBanks/SoportePagoAvisos/soportePagoAviso";

// Al entrar a un master (desde el listado) que aún nadie gestiona: pide confirmar "Ya lo estoy gestionando".
const props = defineProps<{ datos: AvisoExpedienteDatos | null | undefined; confirmando?: boolean }>();
const emit = defineEmits<{ cerrar: []; instructivo: []; gestionando: [] }>();

const filas = computed(() => {
  const d = props.datos ?? {};
  return [
    { icono: "mdi-account-group-outline", label: "Cliente", valor: d.cliente },
    { icono: "mdi-swap-horizontal", label: "Sentido", valor: d.sentido },
    { icono: "mdi-ferry", label: "Tipo de embarque", valor: d.embarque },
    { icono: "mdi-account-multiple-outline", label: "Subtipo", valor: d.subtipo },
  ].filter((f) => !!f.valor);
});
const puedeVerInstructivo = computed(() => !!props.datos?.id_quote);
</script>

<template>
  <article
    class="mgp"
    role="alertdialog"
    aria-labelledby="mgp-titulo"
    aria-describedby="mgp-texto"
  >
    <header class="mgp__head">
      <span
        class="mgp__icono"
        aria-hidden="true"
      >
        <v-icon size="40">mdi-account-question-outline</v-icon>
      </span>
      <div class="mgp__titulos">
        <span class="mgp__eyebrow">Gestión pendiente</span>
        <h2
          id="mgp-titulo"
          class="mgp__titulo"
        >
          Nadie está gestionando este expediente
        </h2>
      </div>
      <v-btn
        icon="mdi-close"
        variant="text"
        class="mgp__cerrar"
        aria-label="Cerrar (ahora no)"
        @click="emit('cerrar')"
      />
    </header>

    <div class="mgp__body">
      <p
        id="mgp-texto"
        class="mgp__texto"
      >
        Si tú lo vas a llevar, confírmalo para que el equipo sepa quién es el responsable.
        Quedará registrado con tu nombre, la fecha y la hora.
      </p>

      <div class="mgp__expediente">
        <span class="mgp__exp-label">
          <v-icon size="22">mdi-folder-outline</v-icon>
          Expediente
        </span>
        <span class="mgp__exp-codigo">{{ datos?.expediente || "—" }}</span>
      </div>

      <dl
        v-if="filas.length"
        class="mgp__tabla"
      >
        <div
          v-for="fila in filas"
          :key="fila.label"
          class="mgp__fila"
        >
          <dt>
            <v-icon size="20">
              {{ fila.icono }}
            </v-icon>
            {{ fila.label }}
          </dt>
          <dd>{{ fila.valor }}</dd>
        </div>
      </dl>

      <footer class="mgp__pie">
        <v-btn
          variant="flat"
          size="x-large"
          block
          prepend-icon="mdi-check-circle-outline"
          class="mgp__btn mgp__btn--principal"
          :loading="confirmando"
          @click="emit('gestionando')"
        >
          Ya lo estoy gestionando
        </v-btn>
        <div class="mgp__secundarios">
          <v-btn
            variant="outlined"
            size="large"
            prepend-icon="mdi-file-document-outline"
            class="mgp__btn"
            :disabled="!puedeVerInstructivo"
            @click="emit('instructivo')"
          >
            Ver instructivo
          </v-btn>
          <v-btn
            variant="text"
            size="large"
            class="mgp__btn mgp__btn--texto"
            @click="emit('cerrar')"
          >
            Ahora no
          </v-btn>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.mgp {
  overflow: hidden;
  background: #ffffff;
  border-radius: 22px;
  box-shadow: 0 24px 60px rgba(18, 48, 107, 0.3);
  color: #1f2a44;
}
.mgp__head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 16px 20px 24px;
  background: linear-gradient(100deg, #fff6e0 0%, #ffe9b8 100%);
  border-bottom: 3px solid #f0b429;
}
.mgp__icono {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  color: #ffffff;
  background: #d98e04;
  border-radius: 18px;
}
.mgp__titulos {
  flex: 1;
  min-width: 0;
}
.mgp__eyebrow {
  display: inline-block;
  padding: 2px 12px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: #8a5a00;
  background: #ffffff;
  border-radius: 999px;
}
.mgp__titulo {
  margin: 6px 0 0;
  font-size: 26px;
  font-weight: 900;
  line-height: 1.2;
  color: #0f1f3d;
}
.mgp__cerrar {
  align-self: flex-start;
  color: #5b3a00 !important;
}
.mgp__body {
  padding: 20px 24px 24px;
}
.mgp__texto {
  margin: 0;
  font-size: 16px;
  line-height: 1.5;
  color: #3b4660;
}
.mgp__expediente {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  padding: 12px 16px;
  background: #eef4ff;
  border: 2px solid #c9dcf7;
  border-radius: 14px;
}
.mgp__exp-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 800;
  color: #12306b;
}
.mgp__exp-codigo {
  padding: 4px 16px;
  font-size: 22px;
  font-weight: 900;
  color: #0f1f3d;
  background: #c9defd;
  border-radius: 999px;
}
.mgp__tabla {
  margin: 12px 0 0;
}
.mgp__fila {
  display: grid;
  grid-template-columns: minmax(170px, 40%) 1fr;
  align-items: center;
  gap: 12px;
  padding: 10px 4px;
  border-bottom: 1px solid #e3e9f2;
}
.mgp__fila:last-child {
  border-bottom: 0;
}
.mgp__fila dt {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  font-weight: 700;
  color: #5b6b86;
}
.mgp__fila dt .v-icon {
  color: #1a4fb4;
}
.mgp__fila dd {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.mgp__pie {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 22px;
}
.mgp__btn {
  font-weight: 800 !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
  border-radius: 14px !important;
}
.mgp__btn--principal {
  font-size: 19px !important;
  color: #ffffff !important;
  background: #1a7f3c !important;
}
.mgp__secundarios {
  display: flex;
  gap: 12px;
}
.mgp__secundarios > * {
  flex: 1;
}
.mgp__btn--texto {
  color: #5b6b86 !important;
}
@media (max-width: 600px) {
  .mgp__head {
    gap: 12px;
    padding: 14px;
  }
  .mgp__icono {
    width: 48px;
    height: 48px;
  }
  .mgp__titulo {
    font-size: 20px;
  }
  .mgp__body {
    padding: 16px;
  }
  .mgp__fila {
    grid-template-columns: 1fr;
    gap: 2px;
  }
  .mgp__secundarios {
    flex-direction: column;
  }
}
</style>
