import { readInventory, type Item, type ItemDetails } from './inventory'

export interface Asset extends Item {
  code: string
  notes: string
  archived: boolean
  tracking?: 'lot' | 'unitaire'
  locations?: Array<{ id: string; name: string; quantity: number }>
}

export interface Loan {
  id: string
  assetId: string
  borrower: string
  team: string
  quantity: number
  returned: number
  due: string
  site?: string
}

export interface Repair {
  id: string
  assetId: string
  issue: string
  quantity: number
  openedAt: string
  closedAt?: string
  site?: string
}

export interface Booking {
  id: string
  assetId: string
  site: string
  borrower: string
  team: string
  quantity: number
  start: string
  end: string
  state: 'pending' | 'collected' | 'cancelled'
}

export const operations = ['Création', 'Modification', 'Entrée', 'Sortie', 'Transfert', 'Réservation', 'Annulation', 'Prêt', 'Retour', 'Maintenance', 'Remise en service', 'Archivage', 'Réactivation'] as const
export type Operation = (typeof operations)[number]

export interface Movement {
  id: string
  assetId: string
  name: string
  operation: Operation
  quantity?: number
  detail: string
  at: string
}

export interface Club {
  assets: Asset[]
  loans: Loan[]
  bookings: Booking[]
  repairs: Repair[]
  movements: Movement[]
}

const storageKey = 'club-foot-intendance-v1'
export const fallback = (): Club => ({ assets: [], loans: [], bookings: [], repairs: [], movements: [] })

export function dateKey(offset = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-')
}

export function remaining(loan: Loan) {
  return loan.quantity - loan.returned
}

export function statusOfLoan(loan: Loan) {
  if (remaining(loan) === 0) return 'Clôturé'
  return loan.due < dateKey() ? 'En retard' : 'En cours'
}

export const primarySite = 'principal'
export const future = '9999-12-31'
const siteOf = (record: { site?: string }) => record.site ?? primarySite

export function sites(asset: Asset) {
  const extra = asset.locations ?? []
  return [{
    id: primarySite, name: asset.location || 'Emplacement principal',
    quantity: asset.quantity - extra.reduce((sum, entry) => sum + entry.quantity, 0),
  }, ...extra]
}

export function stock(club: Club, asset: Asset, site?: string): {
  total: number; onLoan: number; inRepair: number; available: number; reserved: number; free: number
} {
  const matches = (entry: { assetId: string; site?: string }) =>
    entry.assetId === asset.id && (!site || siteOf(entry) === site)
  const total = site ? sites(asset).find((entry) => entry.id === site)?.quantity ?? 0 : asset.quantity
  const onLoan = club.loans.filter(matches)
    .reduce((sum, loan) => sum + remaining(loan), 0)
  const inRepair = club.repairs.filter((repair) => matches(repair) && !repair.closedAt)
    .reduce((sum, repair) => sum + repair.quantity, 0)
  const today = dateKey()
  const reserved = club.bookings.filter((booking) => matches(booking) && booking.state === 'pending' &&
    booking.start <= today && today <= booking.end).reduce((sum, booking) => sum + booking.quantity, 0)
  const available = total - onLoan - inRepair
  const free = site ? Math.max(0, available - reserved) :
    sites(asset).reduce((sum, entry) => sum + stock(club, asset, entry.id).free, 0)
  return { total, onLoan, inRepair, available, reserved, free }
}

// Loan and reservation dates are inclusive. Overdue loans have no projected return date.
export function capacity(club: Club, asset: Asset, site: string, from: string, to: string, exclude?: string) {
  const counts = stock(club, asset, site)
  const today = dateKey()
  const commitments = [
    ...club.loans.filter((entry) => entry.assetId === asset.id && siteOf(entry) === site && remaining(entry) > 0)
      .map((entry) => ({ start: today, end: entry.due < today ? future : entry.due, quantity: remaining(entry) })),
    ...club.bookings.filter((entry) => entry.assetId === asset.id && entry.site === site &&
      entry.state === 'pending' && entry.id !== exclude),
  ].filter((entry) => entry.start <= to && entry.end >= from)
  const dates = new Set([from, ...commitments.map((entry) => entry.start).filter((date) => date > from)])
  let peak = 0
  for (const date of dates) {
    const quantity = commitments.filter((entry) => entry.start <= date && date <= entry.end)
      .reduce((sum, entry) => sum + entry.quantity, 0)
    peak = Math.max(peak, quantity)
  }
  return Math.max(0, counts.total - counts.inRepair - peak)
}

export function bookingStatus(booking: Booking, club: Club, asset?: Asset) {
  if (booking.state === 'collected') return 'Retirée'
  if (booking.state === 'cancelled') return 'Annulée'
  const today = dateKey()
  if (booking.end < today) return 'Expirée'
  const start = booking.start > today ? booking.start : today
  if (!asset || capacity(club, asset, booking.site, start, booking.end, booking.id) < booking.quantity) return 'Stock à vérifier'
  return booking.start === today || booking.start < today ? 'À retirer' : 'Planifiée'
}

export function changeSiteQuantity(asset: Asset, site: string, delta: number): Asset {
  return {
    ...asset,
    quantity: asset.quantity + delta,
    locations: asset.locations?.map((entry) => entry.id === site ? { ...entry, quantity: entry.quantity + delta } : entry),
  }
}

export function stockLabel(available: number, threshold: number) {
  if (available === 0) return 'Rupture'
  return available <= threshold ? 'Stock faible' : 'Disponible'
}

export function movement(asset: Asset, operation: Operation, detail: string, quantity?: number): Movement {
  return { id: crypto.randomUUID(), assetId: asset.id, name: asset.name, operation, detail, quantity, at: new Date().toISOString() }
}

export function readClub(): Club {
  const saved = localStorage.getItem(storageKey)
  if (saved !== null) {
    const club = JSON.parse(saved) as Club
    if (!club || ![club.assets, club.loans, club.repairs, club.movements].every(Array.isArray)) {
      throw new Error('Données locales illisibles')
    }
    return { ...club, bookings: Array.isArray(club.bookings) ? club.bookings : [] }
  }
  if (localStorage.getItem('club-foot-inventory-v1') !== null) {
    return {
      ...fallback(),
      assets: readInventory().map((item, index) => ({
        ...item, code: 'MAT-' + String(index + 1).padStart(3, '0'), notes: '', archived: false,
      })),
    }
  }
  return demo()
}

export function writeClub(club: Club) {
  localStorage.setItem(storageKey, JSON.stringify(club))
}

function demo(): Club {
  const examples: Array<[string, string, ItemDetails['category'], string, number, number]> = [
    ['BAL-001', 'Ballons match taille 5', 'Ballons', 'Local match', 28, 8],
    ['BAL-002', 'Ballons entraînement taille 5', 'Ballons', 'Local académie', 64, 15],
    ['ENT-001', 'Chasubles réversibles', 'Tenues', 'Local académie', 36, 10],
    ['ENT-002', 'Coupelles de délimitation', 'Entraînement', 'Terrain synthétique', 45, 12],
    ['ENT-003', 'Mini-haies 30 cm', 'Entraînement', 'Local académie', 8, 6],
    ['MAT-001', 'Drapeaux de corner', 'Match', 'Local match', 8, 4],
    ['MAT-002', 'Gonfleur électrique', 'Ballons', 'Local match', 1, 0],
    ['SEC-001', 'Trousse de premiers secours', 'Premiers secours', 'Infirmerie', 3, 1],
    ['TEN-001', 'Jeu de maillots domicile', 'Tenues', 'Vestiaire A', 22, 5],
    ['ENT-004', 'Mannequins de frappe', 'Entraînement', 'Terrain synthétique', 5, 2],
    ['MAT-003', 'Tableau de remplacement', 'Match', 'Local match', 2, 1],
    ['ENT-005', 'Échelles de rythme', 'Entraînement', 'Local académie', 4, 4],
  ]
  const assets: Asset[] = examples.map(([code, name, category, location, quantity, threshold]) => ({
    id: code, code, name, category, location, quantity, threshold, notes: '', archived: false,
    tracking: quantity === 1 ? 'unitaire' : 'lot',
    locations: code === 'BAL-002' ? [{ id: 'annexe', name: 'Local annexe', quantity: 14 }] : undefined,
  }))
  const loans: Loan[] = [
    { id: 'loan-1', assetId: 'BAL-002', borrower: 'Staff U17', team: 'U17', quantity: 18, returned: 4, due: dateKey(2) },
    { id: 'loan-2', assetId: 'ENT-003', borrower: 'Staff U15', team: 'U15', quantity: 3, returned: 0, due: dateKey(-2) },
    { id: 'loan-3', assetId: 'TEN-001', borrower: 'Intendance équipe première', team: 'Équipe première', quantity: 16, returned: 0, due: dateKey(4) },
  ]
  const repairs: Repair[] = [
    { id: 'repair-1', assetId: 'MAT-002', issue: 'Contrôler le raccord et la pression.', quantity: 1, openedAt: dateKey(-3) },
    { id: 'repair-2', assetId: 'ENT-004', issue: 'Remplacer un pied fissuré.', quantity: 1, openedAt: dateKey(-1) },
  ]
  const movements = [
    movement(assets[8]!, 'Prêt', 'Intendance équipe première · Équipe première', 16),
    movement(assets[9]!, 'Maintenance', 'Remplacer un pied fissuré.', 1),
    movement(assets[1]!, 'Retour', 'Staff U17 · U17', 4),
    movement(assets[4]!, 'Prêt', 'Staff U15 · U15', 3),
  ].map((entry, index) => ({ ...entry, at: new Date(Date.now() - (index + 1) * 3_600_000).toISOString() }))
  const bookings: Booking[] = [
    { id: 'booking-1', assetId: 'BAL-002', site: 'annexe', borrower: 'Staff U14', team: 'U14', quantity: 8, start: dateKey(), end: dateKey(1), state: 'pending' },
    { id: 'booking-2', assetId: 'ENT-002', site: primarySite, borrower: 'Staff U19', team: 'U19', quantity: 20, start: dateKey(3), end: dateKey(4), state: 'pending' },
  ]
  return { assets, loans, bookings, repairs, movements }
}

export function downloadInventory(rows: Asset[], club: Club, location = '') {
  const csvCell = (value: string | number) => {
    const safe = typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? "'" + value : String(value)
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const lines = [
    ['Référence', 'Désignation', 'Catégorie', 'Emplacement', 'Total', 'En stock', 'En prêt', 'En maintenance', 'Réservé aujourd’hui', 'Libre aujourd’hui', 'Seuil', 'Archivé'],
    ...rows.map((asset) => {
      const assetSites = sites(asset)
      const site = assetSites.find((entry) => entry.name === location)
      const counts = stock(club, asset, site?.id)
      const locations = site?.name ?? assetSites.map((entry) => entry.name + ' (' + entry.quantity + ')').join(' · ')
      return [asset.code, asset.name, asset.category, locations, counts.total, counts.available, counts.onLoan, counts.inRepair, counts.reserved, counts.free, asset.threshold, asset.archived ? 'Oui' : 'Non']
    }),
  ]
  const blob = new Blob(['\uFEFF', lines.map((line) => line.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'inventaire-' + dateKey() + '.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
