<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays } from 'lucide-vue-next'
import { bookingStatus, dateKey, sites, type Asset, type Booking, type Club } from './club'
import StatusBadge from './StatusBadge.vue'

const props = defineProps<{ club: Club }>()
const emit = defineEmits<{ open: [asset: Asset]; collect: [booking: Booking]; cancel: [booking: Booking] }>()
const day = ref('')
const filter = ref('actives')
const format = new Intl.DateTimeFormat('fr-BE', { dateStyle: 'medium' })
const dateLabel = (date: string) => format.format(new Date(date + 'T12:00:00'))
const rows = computed(() => {
  const assets = new Map(props.club.assets.map((asset) => [asset.id, asset]))
  return [...props.club.bookings].sort((a, b) => a.start.localeCompare(b.start))
    .filter((booking) => (!day.value || booking.start <= day.value && booking.end >= day.value) &&
      (filter.value === 'toutes' || booking.state === 'pending' && booking.end >= dateKey()))
    .flatMap((booking) => {
      const asset = assets.get(booking.assetId)
      if (!asset) return []
      return [{
        booking, asset, status: bookingStatus(booking, props.club, asset),
        site: sites(asset).find((site) => site.id === booking.site)?.name ?? '—',
      }]
    })
})
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <div class="section-title"><CalendarDays :size="19" aria-hidden="true" /><h2>Agenda des réservations</h2></div>
      <div class="compact-field">
        <label for="booking-day">Date</label><input id="booking-day" v-model="day" type="date" />
        <button v-if="day" type="button" class="text-button" @click="day = ''">Toutes les dates</button>
        <label for="booking-filter" class="sr-only">État des réservations</label>
        <select id="booking-filter" v-model="filter"><option value="actives">À venir et en cours</option><option value="toutes">Toutes les réservations</option></select>
      </div>
    </div>
    <ul v-if="rows.length" class="booking-list" aria-label="Réservations de matériel">
      <li v-for="row in rows" :key="row.booking.id">
        <div class="booking-date">
          <strong>{{ dateLabel(row.booking.start) }}</strong>
          <span v-if="row.booking.end !== row.booking.start">au {{ dateLabel(row.booking.end) }}</span>
        </div>
        <div class="booking-info">
          <button type="button" class="asset-link" @click="emit('open', row.asset)">{{ row.asset.name }}</button>
          <span class="subline">{{ row.booking.quantity }} unité(s) · {{ row.site }}</span>
        </div>
        <div class="booking-team"><strong>{{ row.booking.team }}</strong><span class="subline">{{ row.booking.borrower }}</span></div>
        <div class="booking-actions">
          <StatusBadge :label="row.status" />
          <button v-if="row.status === 'À retirer' || row.status === 'Stock à vérifier' && row.booking.start <= dateKey()" type="button" class="text-button" @click="emit('collect', row.booking)">Enregistrer le retrait</button>
          <button v-if="row.booking.state === 'pending' && row.status !== 'Expirée'" type="button" class="text-button muted" @click="emit('cancel', row.booking)">Annuler la réservation</button>
        </div>
      </li>
    </ul>
    <p v-else class="empty">Aucune réservation pour cette période.</p>
  </section>
</template>
