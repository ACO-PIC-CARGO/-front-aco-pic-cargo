<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { UsuarioSesion } from "@/types/sesion";
import { storedSessionRow } from "@/utils/sesion";

const nameUser = ref<string | undefined>("");
const acronynO = ref("o");
const imagePath = ref<string | undefined>("");

onMounted(() => {
  _proccessName();
});

function _proccessName() {
  const user = storedSessionRow<UsuarioSesion>("dataUser");
  if (!user) return;
  const namelong = user.names.split(" ");
  nameUser.value = (namelong[0] as unknown as UsuarioSesion).nombrecompleto;
  imagePath.value = user.path;

  if (user.id_sex == 1) {
    acronynO.value = "o";
  } else {
    acronynO.value = "a";
  }
}
</script>

<template>
  <div>
    <div class="_main_avatar__login" />
    <p class="_title__User">
      Bienvenid{{ acronynO }} {{ nameUser }}
    </p>
  </div>
</template>

<style lang="scss" scoped>
._main_avatar__login {
  img {
    width: 15vw;
    height: auto;

    @media (max-width: 800px) {
      width: 45vw;
    }
  }
}
._title__User {
  padding-top: 20px;
  font-size: 2.5vw;

  @media (max-width: 800px) {
    font-size: 6vw;
  }
}
</style>
