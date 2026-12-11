<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Download, LayoutGrid, List, Search, SlidersHorizontal, Star } from 'lucide-vue-next'
import { categories } from './inventory'
import { downloadInventory, sites, stock, stockLabel, type Asset, type Club } from './club'
import { readPreferences, writePreferences, type Filters, type Layout } from './preferences'
import StatusBadge from './StatusBadge.vue'

const props = defineProps<{ club: Club }>()
const emit = defineEmits<{ open: [asset: Asset]; notify: [message: string] }>()

const query = ref('')
const category = ref('')
const locationFilter = ref('')
const condition = ref('')
const filtersOpen = ref(false)
const clearFavoritesDialog = ref<HTMLDialogElement | null>(null)
const preferences = ref(readPreferences())
const options = ['Disponible', 'Stock faible', 'Rupture', 'Archivé']
const normalize = (value: string) => value.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '')
const locations = computed(() => [...new Set(props.club.assets.flatMap((asset) => sites(asset).map((site) => site.name)))].sort((a, b) => a.localeCompare(b, 'fr')))
const current = computed(() => ({ query: query.value.trim(), category: category.value, stock: condition.value, location: locationFilter.value }))
const active = computed(() => Object.values(current.value).some(Boolean))
const favoriteIndex = computed(() => preferences.value.favorites.findIndex((entry) =>
  normalize(entry.query) === normalize(current.value.query) && entry.category === category.value && entry.stock === condition.value && (entry.location ?? '') === locationFilter.value,
))
const matches = computed(() => {
  const keyword = normalize(query.value)
  return props.club.assets.flatMap((asset) => {
    if (asset.archived !== (condition.value === 'Archivé') || category.value && asset.category !== category.value) return []
    const assetSites = sites(asset)
    if (keyword && !normalize([asset.name, asset.code, ...assetSites.map((site) => site.name)].join(' ')).includes(keyword)) return []
    const selected = assetSites.find((site) => site.name === locationFilter.value)
    if (locationFilter.value && !selected) return []
    const counts = stock(props.club, asset, selected?.id)
    const label = asset.archived ? 'Archivé' : stockLabel(counts.available, asset.threshold)
    if (condition.value && label !== condition.value) return []
    return [{ asset, ...counts, label, siteNames: selected?.name ?? assetSites.map((site) => site.name).join(' · ') }]
  })
})

function favoriteLabel(entry: Filters) {
  return [entry.query && `« ${entry.query} »`, entry.category, entry.stock, entry.location].filter(Boolean).join(' · ')
}

function apply(entry: Filters) {
  query.value = entry.query
  category.value = entry.category
  condition.value = entry.stock
  locationFilter.value = entry.location ?? ''
}

function selectFavorite(event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value === 'clear') {
    select.value = String(favoriteIndex.value)
    clearFavoritesDialog.value?.showModal()
    return
  }
  const entry = preferences.value.favorites[Number(select.value)]
  if (entry) apply(entry)
}

function persist() {
  try {
    writePreferences(preferences.value)
    return true
  } catch {
    emit('notify', 'Les préférences sont disponibles pour cette session seulement.')
    return false
  }
}

function toggleFavorite() {
  if (!active.value) return
  const exists = favoriteIndex.value >= 0
  if (exists) preferences.value.favorites.splice(favoriteIndex.value, 1)
  else preferences.value.favorites.push({ ...current.value })
  if (persist()) emit('notify', exists ? 'Filtre retiré des favoris.' : 'Filtre ajouté aux favoris.')
}

function clearFavorites() {
  preferences.value.favorites = []
  clearFavoritesDialog.value?.close()
  if (persist()) emit('notify', 'Tous les filtres favoris ont été supprimés.')
}

function layout(value: Layout) {
  preferences.value.layout = value
  persist()
}
</script>

<template>
  <section class="panel inventory">
    <div class="inventory-tools">
      <div class="tool-row">
        <label class="search">
          <Search :size="18" aria-hidden="true" />
          <span class="sr-only">Rechercher du matériel</span>
          <input v-model="query" type="search" maxlength="80" placeholder="Rechercher un nom, une référence…" />
        </label>
        <button type="button" class="button secondary" :aria-expanded="filtersOpen" aria-controls="inventory-filters" @click="filtersOpen = !filtersOpen">
          <SlidersHorizontal :size="17" aria-hidden="true" /> Filtres <span v-if="category || condition || locationFilter" class="filter-dot" aria-hidden="true"></span>
        </button>
        <label class="favorite-select">
          <Star :size="17" aria-hidden="true" />
          <span class="sr-only">Filtres favoris</span>
          <select :value="favoriteIndex" @change="selectFavorite">
            <option :value="-1" disabled>{{ preferences.favorites.length ? 'Filtres favoris' : 'Aucun favori' }}</option>
            <option v-for="(entry, index) in preferences.favorites" :key="favoriteLabel(entry)" :value="index">{{ favoriteLabel(entry) }}</option>
            <optgroup v-if="preferences.favorites.length" label="Gestion des favoris">
              <option value="clear">Supprimer tous les favoris…</option>
            </optgroup>
          </select>
        </label>
        <div class="view-switch" role="group" aria-label="Affichage de l’inventaire">
          <button type="button" :aria-pressed="preferences.layout === 'table'" aria-label="Tableau" title="Tableau" @click="layout('table')"><List :size="18" aria-hidden="true" /></button>
          <button type="button" :aria-pressed="preferences.layout === 'cards'" aria-label="Cartes" title="Cartes" @click="layout('cards')"><LayoutGrid :size="17" aria-hidden="true" /></button>
        </div>
      </div>
      <div v-show="filtersOpen" id="inventory-filters" class="filter-fields">
        <div><label for="category">Catégorie</label><select id="category" v-model="category"><option value="">Toutes</option><option v-for="entry in categories" :key="entry">{{ entry }}</option></select></div>
        <div><label for="condition">État du stock</label><select id="condition" v-model="condition"><option value="">Références actives</option><option v-for="entry in options" :key="entry">{{ entry }}</option></select></div>
        <div><label for="location-filter">Emplacement</label><select id="location-filter" v-model="locationFilter"><option value="">Tous les emplacements</option><option v-for="entry in locations" :key="entry">{{ entry }}</option></select></div>
      </div>
      <div class="tool-footer">
        <p>{{ matches.length }} référence(s)<template v-if="category || condition || locationFilter"> · {{ [category, condition, locationFilter].filter(Boolean).join(' · ') }}</template></p>
        <div class="toolbar-actions">
          <button v-if="active" type="button" class="text-button" @click="toggleFavorite">{{ favoriteIndex < 0 ? 'Ajouter aux favoris' : 'Retirer des favoris' }}</button>
          <button v-if="active" type="button" class="text-button muted" @click="apply({ query: '', category: '', stock: '' })">Effacer les filtres</button>
          <button type="button" class="text-button" :disabled="!matches.length" @click="downloadInventory(matches.map((row) => row.asset), club, locationFilter)"><Download :size="16" aria-hidden="true" /> Exporter CSV</button>
        </div>
      </div>
    </div>

    <p v-if="!matches.length" class="empty">Aucune référence ne correspond à la recherche.</p>
    <div v-else-if="preferences.layout === 'table'" class="table-wrap" tabindex="0" role="region" aria-label="Tableau de l’inventaire">
      <table class="data-table">
        <thead><tr><th scope="col">Matériel</th><th scope="col">Emplacement</th><th scope="col">Libre aujourd’hui / total</th><th scope="col">État du stock</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          <tr v-for="row in matches" :key="row.asset.id">
            <th scope="row"><button type="button" class="asset-link" @click="emit('open', row.asset)">{{ row.asset.name }}</button><span class="subline">{{ row.asset.code }} · {{ row.asset.category }}</span></th>
            <td>{{ row.siteNames }}</td>
            <td><strong>{{ row.free }}</strong><span class="muted"> / {{ row.total }}</span><span v-if="row.reserved" class="subline">{{ row.reserved }} réservé(s) aujourd’hui</span></td>
            <td><StatusBadge :label="row.label" /></td>
            <td class="text-right"><button type="button" class="icon-button" :aria-label="'Gérer ' + row.asset.name" @click="emit('open', row.asset)"><ChevronRight :size="19" aria-hidden="true" /></button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-else class="asset-grid" aria-label="Cartes du matériel">
      <li v-for="row in matches" :key="row.asset.id">
        <div class="asset-card-head"><span class="subline">{{ row.asset.code }}</span><StatusBadge :label="row.label" /></div>
        <h3>{{ row.asset.name }}</h3>
        <p class="muted">{{ row.asset.category }} · {{ row.siteNames }}</p>
        <div class="asset-card-foot"><span><strong>{{ row.free }} / {{ row.total }}</strong> libres aujourd’hui</span><button type="button" class="text-button" :aria-label="'Gérer ' + row.asset.name" @click="emit('open', row.asset)">Gérer <ChevronRight :size="17" aria-hidden="true" /></button></div>
      </li>
    </ul>
    <dialog ref="clearFavoritesDialog" class="dialog" aria-labelledby="clear-favorites-title" aria-describedby="clear-favorites-description">
      <header class="dialog-head"><h2 id="clear-favorites-title">Supprimer tous les favoris ?</h2></header>
      <form class="dialog-body" @submit.prevent="clearFavorites">
        <p id="clear-favorites-description">La liste des favoris sera vidée. Les filtres appliqués à l’inventaire resteront actifs.</p>
        <footer class="dialog-actions">
          <button type="button" class="button secondary" autofocus @click="clearFavoritesDialog?.close()">Annuler</button>
          <button type="submit" class="button primary">Supprimer tous les favoris</button>
        </footer>
      </form>
    </dialog>
  </section>
</template>
