<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <span class="badge" :class="{
    'badge-green': ['Disponible', 'Clôturé', 'Remis en service', 'À retirer', 'Retirée'].includes(label),
    'badge-amber': ['Stock faible', 'En maintenance', 'Stock à vérifier'].includes(label),
    'badge-red': ['Rupture', 'En retard'].includes(label),
  }"><i aria-hidden="true"></i>{{ label }}</span>
</template>
