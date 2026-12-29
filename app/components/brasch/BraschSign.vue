<script setup lang="ts">
// The counter's lettering, shared by the shop's header and the button that
// leads to it. Takes its size from the parent; unlit while the shop is shut.
withDefaults(defineProps<{ unlit?: boolean }>(), { unlit: false })
</script>

<template>
  <span
    class="sign disp"
    :class="{ unlit }"
  >Brasch's <b>Bargains</b></span>
</template>

<style scoped>
.sign {
  color: var(--khaki);
  font-weight: 800;
  line-height: 0.92;
  letter-spacing: 0.01em;
  text-transform: uppercase;
}
.sign b {
  color: var(--text);
  font-weight: 800;
  background: linear-gradient(180deg, #fff8d6 0%, var(--gold) 52%, #d9a91c 100%);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 0 18px color-mix(in srgb, var(--gold) 24%, transparent));
}
.sign.unlit { color: var(--dim); }
.unlit b { background: none; color: var(--muted); -webkit-text-fill-color: currentColor; filter: none; }
</style>
