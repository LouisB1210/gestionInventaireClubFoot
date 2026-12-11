<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { AlertCircle, ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Boxes, CalendarDays, ClipboardList, Clock3, Gauge, History, MapPin, Package, Plus, Search, Wrench, X } from 'lucide-vue-next'
import InventoryView from './InventoryView.vue'
import PlanningView from './PlanningView.vue'
import MovementList from './MovementList.vue'
import StatusBadge from './StatusBadge.vue'
import { categories, validQuantity } from './inventory'
import { bookingStatus, capacity, changeSiteQuantity, dateKey, fallback, future, movement, operations, primarySite, readClub, remaining, sites, statusOfLoan, stock, stockLabel, writeClub, type Asset, type Booking, type Club, type Operation } from './club'

const navigation = [
  { id: 'synthese', name: 'Tableau de bord', icon: Gauge, title: 'Vue d’ensemble', description: 'Suivez le stock, les prêts et la maintenance du club.' },
  { id: 'inventaire', name: 'Inventaire', icon: Boxes, title: 'Inventaire', description: 'Recherchez vos références et gérez les disponibilités par emplacement.' },
  { id: 'planning', name: 'Réservations', icon: CalendarDays, title: 'Réservations', description: 'Planifiez les besoins des équipes et préparez les retraits de matériel.' },
  { id: 'prets', name: 'Prêts et retours', icon: ArrowLeftRight, title: 'Prêts et retours', description: 'Suivez les dotations aux équipes, les échéances et les retours partiels.' },
  { id: 'maintenance', name: 'Maintenance', icon: Wrench, title: 'Maintenance', description: 'Isolez les équipements à réparer et remettez-les en service après intervention.' },
  { id: 'historique', name: 'Historique', icon: History, title: 'Historique des mouvements', description: 'Retrouvez les entrées, sorties et opérations effectuées sur le matériel.' },
] as const

type View = (typeof navigation)[number]['id']
type Mode = 'detail' | 'asset' | 'stock' | 'loan' | 'return' | 'repair' | 'resolve' | 'archive' | 'book' | 'collect' | 'cancel' | 'transfer'
const getView = () => navigation.find(({ id }) => id === location.hash.slice(1))?.id ?? 'synthese'
const view = ref<View>(getView())
const heading = computed(() => navigation.find(({ id }) => id === view.value)!)
const syncView = () => { view.value = getView() }
onMounted(() => window.addEventListener('hashchange', syncView))
onUnmounted(() => window.removeEventListener('hashchange', syncView))

function go(next: View) {
  view.value = next
  location.hash = next
  window.scrollTo({ top: 0 })
}

const club = ref<Club>(fallback())
const storageError = ref('')
const storageReadable = ref(true)
try {
  club.value = readClub()
} catch {
  storageReadable.value = false
  storageError.value = 'La sauvegarde locale est inaccessible. Les modifications restent temporaires.'
}
const message = ref('')
let feedbackTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(feedbackTimer))
function notify(text: string) {
  message.value = text
  clearTimeout(feedbackTimer)
  feedbackTimer = setTimeout(() => { message.value = '' }, 4500)
}

function commit(changes: Partial<Club>, asset: Asset, operation: Operation, detail: string, quantity?: number) {
  const next = { ...club.value, ...changes, movements: [movement(asset, operation, detail, quantity), ...club.value.movements] }
  club.value = next
  if (storageReadable.value) {
    try {
      writeClub(next)
      storageError.value = ''
    } catch {
      storageError.value = 'La sauvegarde locale a échoué. Les modifications restent temporaires.'
    }
  }
  dialog.value?.close()
  notify(operation + ' enregistré(e).')
}

const activeAssets = computed(() => club.value.assets.filter((asset) => !asset.archived))
const findAsset = (id: string) => club.value.assets.find((asset) => asset.id === id)
const availableAssets = computed(() => activeAssets.value.filter((asset) => stock(club.value, asset).available > 0))
const overdue = computed(() => club.value.loans.filter((loan) => statusOfLoan(loan) === 'En retard'))
const openRepairs = computed(() => club.value.repairs.filter((repair) => !repair.closedAt))
const attentionBookings = computed(() => club.value.bookings
  .map((booking) => ({ booking, status: bookingStatus(booking, club.value, findAsset(booking.assetId)) }))
  .filter(({ status }) => status === 'À retirer' || status === 'Stock à vérifier'))
const lowStock = computed(() => activeAssets.value.map((asset) => ({ asset, ...stock(club.value, asset) }))
  .filter(({ asset, available }) => available <= asset.threshold).sort((a, b) => a.available - b.available))
const metrics = computed(() => [
  { label: 'Références actives', value: activeAssets.value.length, icon: Boxes, detail: 'Dans l’inventaire', view: 'inventaire' },
  { label: 'Unités en stock', value: activeAssets.value.reduce((sum, asset) => sum + stock(club.value, asset).available, 0), icon: Package, detail: 'Hors prêt et maintenance', view: 'inventaire' },
  { label: 'Prêts en cours', value: club.value.loans.filter((loan) => remaining(loan) > 0).length, icon: ArrowLeftRight, detail: overdue.value.length + ' en retard', view: 'prets' },
  { label: 'En maintenance', value: openRepairs.value.reduce((sum, repair) => sum + repair.quantity, 0), icon: Wrench, detail: 'Unités immobilisées', view: 'maintenance' },
] as const)

const loanFilter = ref('Tous')
const repairFilter = ref('Tous')
const movementFilter = ref('')
const historySearch = ref('')
const filteredLoans = computed(() => club.value.loans.filter((loan) => loanFilter.value === 'Tous' || statusOfLoan(loan) === loanFilter.value))
const filteredRepairs = computed(() => club.value.repairs.filter((repair) =>
  repairFilter.value === 'Tous' || Boolean(repair.closedAt) === (repairFilter.value === 'Terminées'),
))
const filteredMovements = computed(() => club.value.movements.filter((entry) =>
  (!movementFilter.value || entry.operation === movementFilter.value) &&
  (entry.name + ' ' + entry.detail).toLocaleLowerCase('fr').includes(historySearch.value.trim().toLocaleLowerCase('fr')),
))
const dateFormat = new Intl.DateTimeFormat('fr-BE', { dateStyle: 'medium' })
const formatDate = (date: string) => dateFormat.format(new Date(date.length === 10 ? date + 'T12:00:00' : date))

const dialog = ref<HTMLDialogElement | null>(null)
const dialogHeading = ref<HTMLHeadingElement | null>(null)
const mode = ref<Mode>('detail')
const selectedId = ref('')
const recordId = ref('')
const formError = ref('')
const asset = computed(() => findAsset(selectedId.value))
const counts = computed(() => asset.value ? stock(club.value, asset.value) : { available: 0, onLoan: 0, inRepair: 0, free: 0 })
const selectedLoan = computed(() => club.value.loans.find((loan) => loan.id === recordId.value))
const selectedRepair = computed(() => club.value.repairs.find((repair) => repair.id === recordId.value))
const selectedBooking = computed(() => club.value.bookings.find((booking) => booking.id === recordId.value))
const stockDirection = ref<'Entrée' | 'Sortie'>('Entrée')
const emptyAsset = () => ({ name: '', code: '', category: 'Ballons' as Asset['category'], location: '', notes: '', quantity: 0, threshold: 5, tracking: 'lot' as NonNullable<Asset['tracking']> })
const form = ref(emptyAsset())
const action = ref({ quantity: 1, damaged: 0, missing: 0, reason: '', borrower: '', team: '', start: '', due: '', site: primarySite, destination: '', newSite: '' })
const materialSites = computed(() => asset.value ? sites(asset.value) : [])
const siteLabel = (record: { assetId: string; site?: string }) => {
  const entry = findAsset(record.assetId)
  return entry ? sites(entry).find((site) => site.id === (record.site ?? primarySite))?.name ?? '—' : '—'
}
const siteAvailability = computed(() => {
  const entry = asset.value
  if (!entry) return 0
  const { site, start, due } = action.value
  const today = dateKey()
  if (mode.value === 'book') return start >= today && due >= start ? capacity(club.value, entry, site, start, due) : 0
  const available = stock(club.value, entry, site).available
  return Math.min(available, capacity(club.value, entry, site, today, mode.value === 'loan' ? due : future))
})
const assetActivity = computed(() => club.value.movements.filter((entry) => entry.assetId === selectedId.value).slice(0, 3))
const assetBookings = computed(() => club.value.bookings
  .filter((entry) => entry.assetId === selectedId.value && entry.state === 'pending' && entry.end >= dateKey())
  .sort((a, b) => a.start.localeCompare(b.start)))
const dialogTitle = computed(() => ({
  detail: asset.value?.name ?? 'Fiche matériel',
  asset: asset.value ? 'Modifier la référence' : 'Nouvelle référence',
  stock: 'Ajuster le stock', loan: 'Enregistrer un prêt', return: 'Enregistrer un retour',
  repair: 'Ouvrir une intervention', resolve: 'Remettre en service',
  archive: asset.value?.archived ? 'Réactiver la référence' : 'Archiver la référence',
  book: 'Réserver du matériel', collect: 'Confirmer le retrait', cancel: 'Annuler la réservation',
  transfer: 'Transférer du matériel',
})[mode.value])

async function open(next: Mode, id = '', record = '') {
  mode.value = next
  selectedId.value = id || (next === 'book' ? activeAssets.value[0]?.id ?? '' : ['loan', 'repair'].includes(next) ? availableAssets.value[0]?.id ?? '' : '')
  recordId.value = record
  formError.value = ''
  stockDirection.value = 'Entrée'
  const original = asset.value
  form.value = original && next === 'asset' ? { ...original, tracking: original.tracking ?? 'lot' } : emptyAsset()
  const availableSite = original && sites(original).find((entry) => stock(club.value, original, entry.id).available > 0)
  action.value = {
    quantity: next === 'return' && selectedLoan.value ? remaining(selectedLoan.value) : 1,
    damaged: 0, missing: 0, reason: '', borrower: '', team: '', start: dateKey(),
    due: next === 'book' ? dateKey(1) : dateKey(7),
    site: ['loan', 'repair', 'transfer'].includes(next) && availableSite ? availableSite.id : primarySite,
    destination: '', newSite: '',
  }
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
  dialogHeading.value?.focus()
}

function updateAsset(current: Asset, changes: Partial<Asset>) {
  return club.value.assets.map((entry) => entry.id === current.id ? { ...entry, ...changes } : entry)
}

function saveAsset() {
  const original = asset.value
  const draft = form.value
  const code = draft.code.trim().toLocaleUpperCase('fr')
  const name = draft.name.trim()
  if (!code || !name || !validQuantity(draft.threshold) || (!original && !validQuantity(draft.quantity))) {
    formError.value = 'Vérifiez la référence, la désignation et les quantités.'
    return
  }
  if (draft.tracking === 'unitaire' && (original?.quantity ?? draft.quantity) > 1) {
    formError.value = 'Une référence suivie à l’unité peut contenir au maximum un équipement.'
    return
  }
  const location = draft.location.trim()
  const primaryName = (location || 'Emplacement principal').toLocaleLowerCase('fr')
  if (original?.locations?.some((entry) => entry.name.toLocaleLowerCase('fr') === primaryName)) {
    formError.value = 'Le nom de l’emplacement principal existe déjà sur cette référence.'
    return
  }
  if (club.value.assets.some((entry) => entry.code.toLocaleUpperCase('fr') === code && entry.id !== original?.id)) {
    formError.value = 'Cette référence est déjà utilisée.'
    return
  }
  const next = {
    id: original?.id ?? crypto.randomUUID(), code, name, category: draft.category,
    location, notes: draft.notes.trim(), quantity: original?.quantity ?? draft.quantity,
    threshold: draft.threshold, archived: original?.archived ?? false, tracking: draft.tracking,
    locations: original?.locations,
  }
  const assets = original ? updateAsset(original, next) : [...club.value.assets, next]
  commit({ assets }, next, original ? 'Modification' : 'Création', original ? 'Fiche matériel mise à jour' : 'Stock initial', original ? undefined : next.quantity)
}

function saveAction() {
  const current = asset.value
  if (!current) return
  const data = action.value
  const amount = data.quantity
  const reason = data.reason.trim()
  const site = data.site
  const siteName = siteLabel({ assetId: current.id, site })
  const available = siteAvailability.value

  switch (mode.value) {
    case 'stock': {
      const entry = stockDirection.value === 'Entrée'
      if (!validQuantity(amount) || !amount || !reason || (!entry && amount > available) ||
        (entry && (!validQuantity(current.quantity + amount) || (current.tracking === 'unitaire' && current.quantity + amount > 1)))) {
        formError.value = 'Vérifiez la quantité et le motif. Une sortie doit respecter le stock disponible et les réservations. Une référence unitaire est limitée à un équipement.'
        return
      }
      commit({ assets: updateAsset(current, changeSiteQuantity(current, site, entry ? amount : -amount)) }, current, stockDirection.value, reason + ' · ' + siteName, amount)
      return
    }
    case 'transfer': {
      const newName = data.newSite.trim()
      const creating = data.destination === 'new'
      const existing = materialSites.value.find((entry) => entry.id === data.destination)
      if (!validQuantity(amount) || !amount || amount > available || site === data.destination ||
        (creating ? !newName || materialSites.value.some((entry) => entry.name.toLocaleLowerCase('fr') === newName.toLocaleLowerCase('fr')) : !existing)) {
        formError.value = 'Vérifiez la quantité transférable et choisissez un emplacement de destination différent.'
        return
      }
      const source = changeSiteQuantity(current, site, -amount)
      const updated = creating
        ? { ...source, quantity: current.quantity, locations: [...(source.locations ?? []), { id: crypto.randomUUID(), name: newName, quantity: amount }] }
        : changeSiteQuantity(source, data.destination, amount)
      commit({ assets: updateAsset(current, updated) }, current, 'Transfert', siteName + ' → ' + (existing?.name ?? newName), amount)
      return
    }
    case 'loan': {
      const borrower = data.borrower.trim()
      const team = data.team.trim()
      if (current.archived || !validQuantity(amount) || !amount || amount > available || !borrower || !team || data.due < dateKey()) {
        formError.value = 'Vérifiez le responsable, l’équipe, l’échéance et la quantité disponible.'
        return
      }
      const loan = { id: crypto.randomUUID(), assetId: current.id, site, borrower, team, quantity: amount, returned: 0, due: data.due }
      commit({ loans: [loan, ...club.value.loans] }, current, 'Prêt', borrower + ' · ' + team + ' · ' + siteName, amount)
      return
    }
    case 'book': {
      const borrower = data.borrower.trim()
      const team = data.team.trim()
      if (current.archived || !validQuantity(amount) || !amount || amount > available || !borrower || !team || data.start < dateKey() || data.due < data.start) {
        formError.value = 'Vérifiez les dates et le stock réservable sur toute la période, ainsi que l’équipe et le responsable.'
        return
      }
      const booking: Booking = { id: crypto.randomUUID(), assetId: current.id, site, borrower, team, quantity: amount, start: data.start, end: data.due, state: 'pending' }
      commit({ bookings: [booking, ...club.value.bookings] }, current, 'Réservation', team + ' · ' + siteName + ' · ' + data.start + ' → ' + data.due, amount)
      return
    }
    case 'collect':
    case 'cancel': {
      const booking = selectedBooking.value
      if (!booking || booking.state !== 'pending') return
      const collected = mode.value === 'collect'
      const today = dateKey()
      if (collected && (today < booking.start || today > booking.end ||
        stock(club.value, current, booking.site).available < booking.quantity ||
        capacity(club.value, current, booking.site, today, booking.end, booking.id) < booking.quantity)) {
        formError.value = 'Le retrait doit avoir lieu pendant le créneau, avec assez de stock disponible.'
        return
      }
      const bookings = club.value.bookings.map((entry): Booking => entry.id === booking.id
        ? { ...entry, state: collected ? 'collected' : 'cancelled' } : entry)
      const loan = { id: crypto.randomUUID(), assetId: current.id, site: booking.site, borrower: booking.borrower, team: booking.team, quantity: booking.quantity, returned: 0, due: booking.end }
      commit({ bookings, loans: collected ? [loan, ...club.value.loans] : club.value.loans },
        current, collected ? 'Prêt' : 'Annulation', booking.team + ' · ' + siteLabel(booking) + (collected ? ' · Retrait de la réservation' : ' · Réservation annulée'), booking.quantity)
      if (collected) go('prets')
      return
    }
    case 'return': {
      const loan = selectedLoan.value
      const total = amount + data.damaged + data.missing
      if (!loan || ![amount, data.damaged, data.missing].every(validQuantity) || !total || total > remaining(loan) ||
        ((data.damaged || data.missing) && !reason)) {
        formError.value = 'Vérifiez le solde du prêt et ajoutez un motif si du matériel est abîmé ou manquant.'
        return
      }
      const loanSite = loan.site ?? primarySite
      const loans = club.value.loans.map((entry) => entry.id === loan.id ? { ...entry, returned: entry.returned + total } : entry)
      const repairs = data.damaged ? [{
        id: crypto.randomUUID(), assetId: current.id, site: loanSite, issue: 'Retour de prêt : ' + reason,
        quantity: data.damaged, openedAt: new Date().toISOString(),
      }, ...club.value.repairs] : club.value.repairs
      const assets = data.missing ? updateAsset(current, changeSiteQuantity(current, loanSite, -data.missing)) : club.value.assets
      const summary = [loan.team, siteLabel(loan), amount + ' en bon état', data.damaged ? data.damaged + ' en maintenance' : '',
        data.missing ? data.missing + ' déclarés perdus' : '', reason].filter(Boolean).join(' · ')
      commit({ loans, repairs, assets }, current, 'Retour', summary, total)
      return
    }
    case 'repair': {
      if (current.archived || !validQuantity(amount) || !amount || amount > available || !reason) {
        formError.value = 'Décrivez le problème et indiquez une quantité disponible.'
        return
      }
      const repair = { id: crypto.randomUUID(), assetId: current.id, site, issue: reason, quantity: amount, openedAt: new Date().toISOString() }
      commit({ repairs: [repair, ...club.value.repairs] }, current, 'Maintenance', reason + ' · ' + siteName, amount)
      return
    }
    case 'resolve': {
      const repair = selectedRepair.value
      if (!repair || repair.closedAt) return
      if (!reason) {
        formError.value = 'Indiquez le travail effectué avant de remettre ce matériel en service.'
        return
      }
      const repairs = club.value.repairs.map((entry) => entry.id === repair.id ? { ...entry, closedAt: new Date().toISOString() } : entry)
      commit({ repairs }, current, 'Remise en service', reason, repair.quantity)
      return
    }
    case 'archive': {
      if (!current.archived && (counts.value.onLoan || counts.value.inRepair || club.value.bookings.some((entry) =>
        entry.assetId === current.id && entry.state === 'pending' && entry.end >= dateKey()))) {
        formError.value = 'Terminez les prêts et interventions, puis traitez les réservations avant d’archiver cette référence.'
        return
      }
      const archived = !current.archived
      commit({ assets: updateAsset(current, { archived }) }, current, archived ? 'Archivage' : 'Réactivation', archived ? 'Référence retirée de l’inventaire actif' : 'Référence de nouveau active')
    }
  }
}
</script>

<template>
  <div class="workspace">
    <aside class="sidebar">
      <a href="#synthese" class="brand" @click.prevent="go('synthese')">
        <span class="brand-mark"><Boxes :size="23" aria-hidden="true" /></span>
        <span><strong>Intendance</strong><small>Gestion matériel</small></span>
      </a>
      <nav aria-label="Navigation principale">
        <button v-for="entry in navigation" :key="entry.id" type="button" :aria-current="view === entry.id ? 'page' : undefined" @click="go(entry.id)">
          <component :is="entry.icon" :size="19" aria-hidden="true" /> {{ entry.name }}
        </button>
      </nav>
      <div class="sidebar-foot"><span class="demo-dot"></span><span>Prototype de démonstration</span></div>
    </aside>

    <main class="content">
      <header class="topline">
        <span>Club de football <span class="topline-separator">/</span> Matériel</span>
        <span class="local-status"><span class="demo-dot"></span> Espace local</span>
      </header>

      <div class="page">
        <header class="page-head">
          <div><h1>{{ heading.title }}</h1><p>{{ heading.description }}</p></div>
          <button v-if="view === 'synthese' || view === 'inventaire'" class="button primary" type="button" @click="open('asset')"><Plus :size="19" aria-hidden="true" /> Nouvelle référence</button>
          <button v-else-if="view === 'planning'" class="button primary" type="button" :disabled="!activeAssets.length" @click="open('book')"><Plus :size="19" aria-hidden="true" /> Nouvelle réservation</button>
          <button v-else-if="view === 'prets'" class="button primary" type="button" :disabled="!availableAssets.length" @click="open('loan')"><Plus :size="19" aria-hidden="true" /> Nouveau prêt</button>
          <button v-else-if="view === 'maintenance'" class="button primary" type="button" :disabled="!availableAssets.length" @click="open('repair')"><Plus :size="19" aria-hidden="true" /> Nouvelle intervention</button>
        </header>

        <p v-if="storageError" class="inline-alert" role="alert">{{ storageError }}</p>

        <template v-if="view === 'synthese'">
          <section class="summary-banner" aria-labelledby="operational-title">
            <div class="banner-content"><div class="banner-kicker"><span class="demo-dot"></span> Suivi opérationnel</div><h2 id="operational-title">Préparer une sortie<br class="hidden sm:inline" /> de matériel</h2><p>Vérifiez le stock et planifiez les retraits pour les prochaines séances.</p><div class="banner-actions"><button class="button banner-button" type="button" @click="go('inventaire')">Ouvrir l’inventaire <ArrowRight :size="17" aria-hidden="true" /></button><button class="button banner-outline" type="button" @click="go('planning')"><CalendarDays :size="17" aria-hidden="true" /> Voir l’agenda</button></div></div>
            <div class="pitch" aria-hidden="true"><div class="pitch-box"></div></div>
          </section>

          <section class="metrics" aria-label="Indicateurs">
            <button v-for="metric in metrics" :key="metric.label" type="button" class="panel metric" @click="go(metric.view)">
              <span class="metric-head"><span class="metric-icon"><component :is="metric.icon" :size="19" aria-hidden="true" /></span><ArrowUpRight :size="16" class="muted" aria-hidden="true" /></span>
              <span class="metric-label">{{ metric.label }}</span><strong>{{ metric.value }}</strong><small>{{ metric.detail }}</small>
            </button>
          </section>

          <div class="dashboard-grid">
            <section class="panel">
              <header class="panel-head"><div class="section-title"><AlertCircle :size="19" aria-hidden="true" /><h2>À surveiller</h2></div><span class="count">{{ lowStock.length + overdue.length + attentionBookings.length }}</span></header>
              <ul v-if="lowStock.length || overdue.length || attentionBookings.length" class="attention-list">
                <li v-for="{ booking, status } in attentionBookings.slice(0, 3)" :key="booking.id"><div><strong>{{ findAsset(booking.assetId)?.name }}</strong><span>{{ status }} · {{ booking.team }} · {{ siteLabel(booking) }}</span></div><button class="text-button" type="button" @click="go('planning')">Agenda <ArrowRight :size="15" aria-hidden="true" /></button></li>
                <li v-for="loan in overdue.slice(0, 3)" :key="loan.id"><div><strong>{{ findAsset(loan.assetId)?.name }}</strong><span>Prêt en retard · {{ loan.team }}</span></div><button class="text-button" type="button" @click="open('return', loan.assetId, loan.id)">Retour <ArrowRight :size="15" aria-hidden="true" /></button></li>
                <li v-for="row in lowStock.slice(0, 4)" :key="row.asset.id"><div><strong>{{ row.asset.name }}</strong><span>{{ row.available }} disponible(s) · Seuil {{ row.asset.threshold }}</span></div><button class="text-button" type="button" :aria-label="'Fiche ' + row.asset.name" @click="open('detail', row.asset.id)">Fiche <ArrowRight :size="15" aria-hidden="true" /></button></li>
              </ul>
              <p v-else class="empty">Aucune alerte en cours.</p>
            </section>
            <section class="panel">
              <header class="panel-head"><div class="section-title"><Clock3 :size="19" aria-hidden="true" /><h2>Activité récente</h2></div><button class="text-button" type="button" @click="go('historique')">Tout voir <ArrowRight :size="15" aria-hidden="true" /></button></header>
              <MovementList :entries="club.movements.slice(0, 5)" />
            </section>
          </div>
        </template>

        <InventoryView v-show="view === 'inventaire'" :club="club" @open="open('detail', $event.id)" @notify="notify" />
        <PlanningView v-if="view === 'planning'" :club="club" @open="open('detail', $event.id)" @collect="open('collect', $event.assetId, $event.id)" @cancel="open('cancel', $event.assetId, $event.id)" />

        <section v-if="view === 'prets'" class="panel">
          <div class="panel-head"><h2>Registre des prêts</h2><div class="compact-field"><label for="loan-filter">État du prêt</label><select id="loan-filter" v-model="loanFilter"><option>Tous</option><option>En cours</option><option>En retard</option><option>Clôturé</option></select></div></div>
          <div v-if="filteredLoans.length" class="table-wrap" tabindex="0" role="region" aria-label="Registre des prêts"><table class="data-table operation-table">
            <thead><tr><th scope="col">Matériel</th><th scope="col">Équipe / responsable</th><th scope="col">Restant</th><th scope="col">Échéance</th><th scope="col">État</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody><tr v-for="loan in filteredLoans" :key="loan.id">
              <th scope="row"><button class="asset-link" type="button" @click="open('detail', loan.assetId)">{{ findAsset(loan.assetId)?.name }}</button><span class="subline">{{ siteLabel(loan) }}</span></th>
              <td><strong>{{ loan.team }}</strong><span class="subline">{{ loan.borrower }}</span></td>
              <td data-field="Restant">{{ remaining(loan) }} / {{ loan.quantity }}</td><td data-field="Échéance">{{ formatDate(loan.due) }}</td><td><StatusBadge :label="statusOfLoan(loan)" /></td>
              <td><button v-if="remaining(loan)" class="text-button" type="button" @click="open('return', loan.assetId, loan.id)"><ArrowDownLeft :size="16" aria-hidden="true" /> Retour</button></td>
            </tr></tbody>
          </table></div>
          <p v-else class="empty">Aucun prêt pour cet état.</p>
        </section>

        <section v-if="view === 'maintenance'" class="panel">
          <div class="panel-head"><h2>Interventions</h2><div class="compact-field"><label for="repair-filter">État de l’intervention</label><select id="repair-filter" v-model="repairFilter"><option>Tous</option><option>En cours</option><option>Terminées</option></select></div></div>
          <div v-if="filteredRepairs.length" class="table-wrap" tabindex="0" role="region" aria-label="Registre des interventions"><table class="data-table operation-table">
            <thead><tr><th scope="col">Matériel</th><th scope="col">Problème signalé</th><th scope="col">Quantité</th><th scope="col">Signalement</th><th scope="col">État</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody><tr v-for="repair in filteredRepairs" :key="repair.id">
              <th scope="row"><button class="asset-link" type="button" @click="open('detail', repair.assetId)">{{ findAsset(repair.assetId)?.name }}</button><span class="subline">{{ siteLabel(repair) }}</span></th>
              <td>{{ repair.issue }}</td><td data-field="Quantité">{{ repair.quantity }}</td><td data-field="Signalement">{{ formatDate(repair.openedAt) }}</td><td><StatusBadge :label="repair.closedAt ? 'Remis en service' : 'En maintenance'" /></td>
              <td><button v-if="!repair.closedAt" type="button" class="text-button" @click="open('resolve', repair.assetId, repair.id)">Clôturer</button></td>
            </tr></tbody>
          </table></div>
          <p v-else class="empty">Aucune intervention pour cet état.</p>
        </section>

        <section v-if="view === 'historique'" class="panel">
          <div class="panel-head"><div class="section-title"><ClipboardList :size="19" aria-hidden="true" /><h2>Journal d’activité</h2></div></div>
          <div class="history-filters">
            <label class="search"><Search :size="18" aria-hidden="true" /><span class="sr-only">Rechercher dans l’historique</span><input v-model="historySearch" type="search" placeholder="Rechercher dans l’historique" /></label>
            <div class="compact-field"><label for="movement-filter">Opération</label><select id="movement-filter" v-model="movementFilter"><option value="">Toutes</option><option v-for="operation in operations" :key="operation">{{ operation }}</option></select></div>
          </div>
          <MovementList :entries="filteredMovements" />
        </section>
      </div>
    </main>
  </div>

  <p v-if="message" class="toast" role="status">{{ message }}</p>

  <dialog ref="dialog" class="dialog" aria-labelledby="dialog-title">
    <header class="dialog-head"><h2 id="dialog-title" ref="dialogHeading" tabindex="-1">{{ dialogTitle }}</h2><button class="icon-button" type="button" aria-label="Fermer" @click="dialog?.close()"><X :size="20" aria-hidden="true" /></button></header>

    <div v-if="mode === 'detail' && asset" class="dialog-body">
      <div class="detail-meta"><span>{{ asset.code }} · {{ asset.category }} · {{ asset.tracking === 'unitaire' ? 'Suivi unitaire' : 'Suivi par lot' }}</span><StatusBadge :label="asset.archived ? 'Archivé' : stockLabel(counts.available, asset.threshold)" /></div>
      <dl class="detail-stats">
        <div><dt>Total</dt><dd>{{ asset.quantity }}</dd></div><div><dt>Libre aujourd’hui</dt><dd>{{ counts.free }}</dd></div>
        <div><dt>En prêt</dt><dd>{{ counts.onLoan }}</dd></div><div><dt>En maintenance</dt><dd>{{ counts.inRepair }}</dd></div>
      </dl>
      <p class="muted">Seuil d’alerte : {{ asset.threshold }}</p>
      <p v-if="asset.notes" class="asset-notes">{{ asset.notes }}</p>
      <div class="detail-actions">
        <button v-if="!asset.archived" class="button primary" type="button" @click="open('stock', asset.id)">Ajuster le stock</button>
        <button v-if="!asset.archived" class="button secondary" type="button" @click="open('book', asset.id)">Réserver</button>
        <button v-if="!asset.archived" class="button secondary" type="button" :disabled="counts.available === 0" @click="open('loan', asset.id)">Prêter</button>
        <button v-if="!asset.archived" class="button secondary" type="button" :disabled="counts.available === 0" @click="open('transfer', asset.id)">Transférer</button>
        <button v-if="!asset.archived" class="button secondary" type="button" :disabled="counts.available === 0" @click="open('repair', asset.id)">Mettre en maintenance</button>
        <button class="button secondary" type="button" @click="open('asset', asset.id)">Modifier</button>
        <button class="button secondary" type="button" @click="open('archive', asset.id)">{{ asset.archived ? 'Réactiver' : 'Archiver' }}</button>
      </div>
      <section class="detail-section" aria-label="Stock par emplacement">
        <h3 class="detail-location"><MapPin :size="17" aria-hidden="true" /> Stock par emplacement</h3>
        <ul class="detail-list">
          <li v-for="site in materialSites" :key="site.id"><strong>{{ site.name }}</strong><span>{{ stock(club, asset, site.id).free }} libre(s) aujourd’hui / {{ site.quantity }} au total</span></li>
        </ul>
      </section>
      <section v-if="assetBookings.length" class="detail-section">
        <h3>Réservations actives</h3>
        <ul class="detail-list"><li v-for="booking in assetBookings" :key="booking.id"><strong>{{ booking.team }} · {{ siteLabel(booking) }}</strong><span>{{ booking.quantity }} unité(s) · {{ formatDate(booking.start) }} → {{ formatDate(booking.end) }}</span></li></ul>
      </section>
      <section v-if="assetActivity.length" class="detail-section">
        <h3>Derniers mouvements</h3>
        <MovementList :entries="assetActivity" />
      </section>
    </div>

    <form v-else-if="mode === 'asset'" class="dialog-body form" @submit.prevent="saveAsset">
      <div class="field-grid">
        <label>Référence interne<input v-model="form.code" placeholder="Ex. ENT-012" maxlength="24" required /></label>
        <label>Catégorie<select v-model="form.category"><option v-for="category in categories" :key="category">{{ category }}</option></select></label>
      </div>
      <label>Désignation<input v-model="form.name" maxlength="80" required /></label>
      <label>Emplacement principal<input v-model="form.location" maxlength="60" placeholder="Ex. Local académie" /></label>
      <label>Mode de suivi<select v-model="form.tracking"><option value="lot">Par lot</option><option value="unitaire">À l’unité</option></select></label>
      <div class="field-grid">
        <label v-if="!asset">Quantité initiale<input v-model.number="form.quantity" type="number" min="0" step="1" required /></label>
        <label>Seuil d’alerte<input v-model.number="form.threshold" type="number" min="0" step="1" required /></label>
      </div>
      <label>Notes<textarea v-model="form.notes" maxlength="320" rows="2"></textarea></label>
      <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      <footer class="dialog-actions"><button type="button" class="button secondary" @click="dialog?.close()">Annuler</button><button type="submit" class="button primary">Enregistrer</button></footer>
    </form>

    <form v-else class="dialog-body form" @submit.prevent="saveAction">
      <label v-if="['loan', 'repair', 'book'].includes(mode)">Matériel
        <select v-model="selectedId" required @change="action.site = primarySite"><option value="" disabled>Choisir une référence</option><option v-for="entry in mode === 'book' ? activeAssets : availableAssets" :key="entry.id" :value="entry.id">{{ entry.code }} · {{ entry.name }}</option></select>
      </label>
      <p v-else-if="asset" class="detail-meta">{{ asset.name }} · {{ asset.code }}</p>

      <p v-if="mode === 'archive'" class="muted">{{ asset?.archived ? 'Cette référence réapparaîtra dans l’inventaire actif.' : 'Cette référence quittera l’inventaire actif. Ses mouvements resteront consultables.' }}</p>
      <p v-if="selectedBooking && (mode === 'collect' || mode === 'cancel')" class="muted">
        {{ selectedBooking.quantity }} unité(s) · {{ selectedBooking.team }} · {{ siteLabel(selectedBooking) }}.
        {{ mode === 'collect' ? 'Le retrait créera un prêt à rendre le ' + formatDate(selectedBooking.end) + '.' : 'L’annulation libérera ce stock sur le créneau.' }}
      </p>
      <label v-if="mode === 'stock'">Type de mouvement<select v-model="stockDirection"><option>Entrée</option><option>Sortie</option></select></label>
      <label v-if="['stock', 'loan', 'repair', 'book', 'transfer'].includes(mode)">{{ mode === 'transfer' ? 'Emplacement de départ' : 'Emplacement' }}
        <select v-model="action.site" required @change="action.destination = ''"><option v-for="site in materialSites" :key="site.id" :value="site.id">{{ site.name }}</option></select>
      </label>
      <template v-if="mode === 'transfer'">
        <label>Destination<select v-model="action.destination" required><option value="" disabled>Choisir un emplacement</option><option v-for="site in materialSites.filter((entry) => entry.id !== action.site)" :key="site.id" :value="site.id">{{ site.name }}</option><option value="new">Nouvel emplacement</option></select></label>
        <label v-if="action.destination === 'new'">Nom du nouvel emplacement<input v-model="action.newSite" maxlength="60" required /></label>
      </template>

      <template v-if="mode === 'loan' || mode === 'book'">
        <div class="field-grid"><label>Équipe<input v-model="action.team" maxlength="60" placeholder="Ex. U17" required /></label><label>Responsable<input v-model="action.borrower" maxlength="80" required /></label></div>
        <div v-if="mode === 'book'" class="field-grid">
          <label>Date de retrait<input v-model="action.start" type="date" :min="dateKey()" required /></label>
          <label>Date de retour prévue<input v-model="action.due" type="date" :min="action.start || dateKey()" required /></label>
        </div>
        <label v-else>Date de retour prévue<input v-model="action.due" type="date" :min="dateKey()" required /></label>
      </template>
      <template v-if="mode === 'return' && selectedLoan">
        <p class="muted">{{ selectedLoan.team }} · {{ siteLabel(selectedLoan) }} · {{ remaining(selectedLoan) }} unité(s) à traiter.</p>
        <div class="field-grid return-fields">
          <label>En bon état<input v-model.number="action.quantity" type="number" min="0" step="1" required /></label>
          <label>Abîmé<input v-model.number="action.damaged" type="number" min="0" step="1" required /></label>
          <label>Déclaré perdu<input v-model.number="action.missing" type="number" min="0" step="1" required /></label>
        </div>
        <p class="muted">Les unités abîmées passent en maintenance. Les unités déclarées perdues sont retirées du stock. Les unités non saisies restent à rendre.</p>
        <label v-if="action.damaged || action.missing">Motif du retour<input v-model="action.reason" maxlength="240" required /></label>
      </template>
      <p v-if="mode === 'resolve' && selectedRepair" class="muted">{{ selectedRepair.quantity }} unité(s) seront de nouveau disponibles.</p>

      <label v-if="['loan', 'book', 'stock', 'repair', 'transfer'].includes(mode)">Quantité
        <input v-model.number="action.quantity" type="number" min="1" step="1" required />
      </label>
      <p v-if="mode === 'book'" class="muted">{{ siteAvailability }} unité(s) réservable(s) sur toute la période.</p>
      <p v-else-if="['loan', 'repair', 'transfer'].includes(mode) || (mode === 'stock' && stockDirection === 'Sortie')" class="muted">{{ siteAvailability }} unité(s) mobilisable(s) à cet emplacement après prise en compte des réservations.</p>
      <label v-if="mode === 'stock' || mode === 'repair' || mode === 'resolve'">
        {{ mode === 'repair' ? 'Problème constaté' : mode === 'resolve' ? 'Travail effectué' : 'Motif du mouvement' }}
        <textarea v-model="action.reason" maxlength="240" rows="2" required></textarea>
      </label>
      <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      <footer class="dialog-actions"><button type="button" class="button secondary" @click="dialog?.close()">Annuler</button><button type="submit" class="button primary">Confirmer</button></footer>
    </form>
  </dialog>
</template>
