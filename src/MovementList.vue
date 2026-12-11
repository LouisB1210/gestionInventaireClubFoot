<script setup lang="ts">
import { ArrowDownLeft, ArrowUpRight, History } from 'lucide-vue-next'
import type { Movement } from './club'

defineProps<{ entries: Movement[] }>()
const formatter = new Intl.DateTimeFormat('fr-BE', { dateStyle: 'medium', timeStyle: 'short' })
</script>

<template>
  <ul v-if="entries.length" class="movement-list">
    <li v-for="entry in entries" :key="entry.id">
      <span class="movement-icon" aria-hidden="true">
        <ArrowDownLeft v-if="['Entrée', 'Retour', 'Remise en service'].includes(entry.operation)" :size="17" />
        <ArrowUpRight v-else-if="['Sortie', 'Prêt', 'Maintenance'].includes(entry.operation)" :size="17" />
        <History v-else :size="17" />
      </span>
      <div class="movement-text">
        <strong>{{ entry.operation }} · {{ entry.name }}</strong>
        <span>{{ entry.detail }}<template v-if="entry.quantity !== undefined"> · {{ entry.quantity }} unité(s)</template></span>
      </div>
      <time :datetime="entry.at">{{ formatter.format(new Date(entry.at)) }}</time>
    </li>
  </ul>
  <p v-else class="empty">Aucun mouvement à afficher.</p>
</template>
