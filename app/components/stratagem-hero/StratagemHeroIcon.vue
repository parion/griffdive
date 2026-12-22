<script setup lang="ts">
import { ITEMS_BY_ID } from '~~/shared/data/catalog'
import { itemImageUrl } from '~~/shared/data/images'
import { MISSION_CALL_ART } from '~/utils/missionCallArt'

const props = defineProps<{
  stratagemId: string
}>()

const item = computed(() => ITEMS_BY_ID.get(props.stratagemId) ?? null)
const image = computed(() => (item.value ? itemImageUrl(item.value) : undefined))
const art = computed(() => MISSION_CALL_ART[props.stratagemId])
</script>

<template>
  <img
    v-if="image"
    class="hero-icon"
    :src="image"
    alt=""
    draggable="false"
  >
  <svg
    v-else
    class="hero-icon"
    viewBox="0 0 96 96"
    aria-hidden="true"
  >
    <path
      class="frame"
      d="M2.5 2.5h91v91h-91z"
    />
    <template v-if="art">
      <path
        class="body"
        fill-rule="evenodd"
        :d="art.body"
      />
      <path
        v-if="art.waves"
        class="waves"
        :d="art.waves"
      />
      <path
        v-if="art.detail"
        class="detail"
        :d="art.detail"
      />
    </template>
  </svg>
</template>

<style scoped>
/* The mission yellow and cream match the catalog art's muted frame colours. */
.hero-icon {
  --call: #d8b848;
  --call-ground: #151002;
  --call-light: #fffff0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.frame { fill: var(--call-ground); stroke: var(--call); stroke-width: 5; }
.body { fill: var(--call); }
.waves { fill: none; stroke: var(--call-light); stroke-width: 5; }

.detail {
  fill: var(--call-light);
  stroke: var(--call-ground);
  stroke-width: 5;
  paint-order: stroke;
}
</style>
