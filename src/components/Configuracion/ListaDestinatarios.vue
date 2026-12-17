<script setup lang="ts">
import { computed, ref } from "vue";

// Lista con casillas para elegir destinatarios: todos de una vez, por grupo o uno por uno.
// Con "grupos" muestra un árbol (p. ej. Rol → Usuario); con un solo grupo sin título, una lista plana.
// Usa scroll virtual, así que aguanta miles de filas.
export interface ItemLista { value: number; title: string; subtitle?: string }
export interface GrupoLista { key: string; title: string; subtitle?: string; items: ItemLista[] }

const props = withDefaults(defineProps<{
  grupos: GrupoLista[];
  disabled?: boolean;
  buscarPlaceholder?: string;
  sinResultados?: string;
  // texto del contador: "3 de 25 usuarios elegidos"
  nombrePlural?: string;
  // una sola opción: marcar una desmarca la anterior y no hay "Seleccionar todos" ni casilla de grupo
  unico?: boolean;
}>(), {
  disabled: false,
  buscarPlaceholder: "Buscar...",
  sinResultados: "No hay resultados con ese texto",
  nombrePlural: "elegidos",
  unico: false,
});
const seleccion = defineModel<number[]>({ required: true });

const busqueda = ref("");
const plano = computed(() => props.grupos.length === 1 && !props.grupos[0]!.title);
// grupos abiertos (al buscar se abren solos los que tienen coincidencias)
const abiertos = ref<Set<string>>(new Set());

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const filtrados = computed<GrupoLista[]>(() => {
  const q = normalizar(busqueda.value.trim());
  if (!q) return props.grupos;
  return props.grupos
    .map((g) => (normalizar(g.title).includes(q)
      ? g
      : { ...g, items: g.items.filter((i) => normalizar(`${i.title} ${i.subtitle ?? ""}`).includes(q)) }))
    .filter((g) => g.items.length);
});
const elegidos = computed(() => new Set(seleccion.value));
const idsDe = (items: ItemLista[]) => [...new Set(items.map((i) => i.value))];
const visibles = computed(() => idsDe(filtrados.value.flatMap((g) => g.items)));
const totalUnicos = computed(() => idsDe(props.grupos.flatMap((g) => g.items)).length);

type Estado = "todos" | "algunos" | "ninguno";
const estadoDe = (ids: number[]): Estado => {
  const n = ids.filter((id) => elegidos.value.has(id)).length;
  return n === 0 ? "ninguno" : n === ids.length ? "todos" : "algunos";
};
function marcar(ids: number[], valor: boolean) {
  if (props.disabled) return;
  if (props.unico) {
    const id = ids[ids.length - 1];
    seleccion.value = valor && id !== undefined ? [id] : seleccion.value.filter((x) => !ids.includes(x));
    return;
  }
  const s = new Set(seleccion.value);
  for (const id of ids) {
    if (valor) s.add(id);
    else s.delete(id);
  }
  seleccion.value = [...s];
}
const alternarIds = (ids: number[]) => marcar(ids, estadoDe(ids) !== "todos");

const estaAbierto = (key: string) => plano.value || !!busqueda.value.trim() || abiertos.value.has(key);
function alternarGrupo(key: string) {
  const s = new Set(abiertos.value);
  if (s.has(key)) s.delete(key);
  else s.add(key);
  abiertos.value = s;
}

// filas del scroll virtual: cabecera de grupo + sus ítems si está abierto
type Fila =
  | { tipo: "grupo"; key: string; grupo: GrupoLista }
  | { tipo: "item"; key: string; item: ItemLista; enGrupo: boolean };
const filas = computed<Fila[]>(() => filtrados.value.flatMap((g) => {
  const cab: Fila[] = plano.value ? [] : [{ tipo: "grupo", key: `g-${g.key}`, grupo: g }];
  if (!estaAbierto(g.key)) return cab;
  return [...cab, ...g.items.map((item) => ({ tipo: "item" as const, key: `${g.key}-${item.value}`, item, enGrupo: !plano.value }))];
}));
const ALTO_FILA = 52;
const altoLista = computed(() => Math.min(Math.max(filas.value.length, 1), 7) * ALTO_FILA);
</script>

<template>
  <div
    class="ldest"
    :class="{ 'ldest--off': disabled }"
  >
    <div class="ldest__top">
      <v-text-field
        v-model="busqueda"
        :placeholder="buscarPlaceholder"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        class="ldest__buscar"
      />
      <label
        v-if="!unico"
        class="ldest__todos"
        :class="{ 'ldest__todos--off': disabled || !visibles.length }"
      >
        <v-checkbox-btn
          :model-value="estadoDe(visibles) === 'todos' && visibles.length > 0"
          :indeterminate="estadoDe(visibles) === 'algunos'"
          :disabled="disabled || !visibles.length"
          density="compact"
          color="primary"
          @update:model-value="alternarIds(visibles)"
        />
        {{ busqueda.trim() ? "Seleccionar los encontrados" : "Seleccionar todos" }}
      </label>
    </div>

    <p
      v-if="!filas.length"
      class="ldest__vacio"
    >
      {{ grupos.length ? sinResultados : "No hay opciones para elegir." }}
    </p>
    <v-virtual-scroll
      v-else
      :items="filas"
      :item-height="ALTO_FILA"
      :height="altoLista"
      item-key="key"
      class="ldest__lista"
    >
      <template #default="{ item: fila }">
        <div
          v-if="fila.tipo === 'grupo'"
          class="ldest__fila ldest__fila--grupo"
        >
          <button
            type="button"
            class="ldest__flecha"
            :aria-expanded="estaAbierto(fila.grupo.key)"
            :aria-label="estaAbierto(fila.grupo.key) ? `Cerrar ${fila.grupo.title}` : `Abrir ${fila.grupo.title}`"
            @click="alternarGrupo(fila.grupo.key)"
          >
            <v-icon size="20">
              {{ estaAbierto(fila.grupo.key) ? "mdi-chevron-down" : "mdi-chevron-right" }}
            </v-icon>
          </button>
          <v-checkbox-btn
            v-if="!unico"
            :model-value="estadoDe(idsDe(fila.grupo.items)) === 'todos'"
            :indeterminate="estadoDe(idsDe(fila.grupo.items)) === 'algunos'"
            :disabled="disabled"
            density="compact"
            color="primary"
            @update:model-value="alternarIds(idsDe(fila.grupo.items))"
          />
          <button
            type="button"
            class="ldest__texto"
            @click="alternarGrupo(fila.grupo.key)"
          >
            <span class="ldest__titulo ldest__titulo--grupo">{{ fila.grupo.title }}</span>
            <span class="ldest__sub">
              {{ idsDe(fila.grupo.items).filter((id) => elegidos.has(id)).length }} de {{ idsDe(fila.grupo.items).length }}
              {{ fila.grupo.subtitle ? `· ${fila.grupo.subtitle}` : "" }}
            </span>
          </button>
        </div>
        <label
          v-else
          class="ldest__fila"
          :class="{ 'ldest__fila--hijo': fila.enGrupo }"
        >
          <v-checkbox-btn
            :model-value="elegidos.has(fila.item.value)"
            :disabled="disabled"
            density="compact"
            color="primary"
            @update:model-value="marcar([fila.item.value], !elegidos.has(fila.item.value))"
          />
          <span class="ldest__texto">
            <span class="ldest__titulo">{{ fila.item.title }}</span>
            <span
              v-if="fila.item.subtitle"
              class="ldest__sub"
            >{{ fila.item.subtitle }}</span>
          </span>
        </label>
      </template>
    </v-virtual-scroll>

    <div class="ldest__pie">
      {{ seleccion.length }} de {{ totalUnicos }} {{ nombrePlural }}
      <v-btn
        v-if="seleccion.length && !disabled"
        variant="text"
        size="small"
        density="compact"
        class="ldest__limpiar"
        @click="seleccion = []"
      >
        Quitar todos
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.ldest {
  border: 1px solid #cfd8e6;
  border-top: 0;
  border-radius: 0 0 12px 12px;
  background: #fff;
}
.ldest--off {
  opacity: 0.75;
}
.ldest__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 10px 12px;
  border-bottom: 1px solid #e5ebf4;
}
.ldest__buscar {
  flex: 1 1 220px;
}
.ldest__todos {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: #0b2a5b;
  cursor: pointer;
  white-space: nowrap;
}
.ldest__todos--off {
  cursor: default;
  color: #94a3b8;
}
.ldest__lista {
  overflow-x: hidden;
}
.ldest__fila {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 52px;
  padding: 4px 12px;
  border-bottom: 1px solid #f1f4f9;
  cursor: pointer;
}
.ldest__fila--grupo {
  background: #f6f9fe;
  cursor: default;
}
.ldest__fila--hijo {
  padding-left: 48px;
}
.ldest__flecha {
  display: inline-flex;
  color: #0b2a5b;
}
.ldest__texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  text-align: left;
  line-height: 1.25;
}
.ldest__titulo {
  color: #0f172a;
  overflow-wrap: anywhere;
}
.ldest__titulo--grupo {
  font-weight: 700;
  color: #0b2a5b;
}
.ldest__sub {
  font-size: 0.82rem;
  color: #64748b;
  overflow-wrap: anywhere;
}
.ldest__vacio {
  margin: 0;
  padding: 18px 14px;
  color: #64748b;
}
.ldest__pie {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-top: 1px solid #e5ebf4;
  font-size: 0.88rem;
  color: #475569;
}
.ldest__limpiar {
  text-transform: none;
  letter-spacing: 0;
}
</style>
