export const categories = [
  'Ballons',
  'Entraînement',
  'Tenues',
  'Match',
  'Premiers secours',
  'Autre',
] as const

export interface ItemDetails {
  name: string
  category: (typeof categories)[number]
  location: string
  quantity: number
  threshold: number
}

export interface Item extends ItemDetails {
  id: string
}

export function stockStatus(item: ItemDetails) {
  if (item.quantity === 0) return 'Rupture'
  if (item.quantity <= item.threshold) return 'Stock faible'
  return 'Disponible'
}

const storageKey = 'club-foot-inventory-v1'

const sampleItems: Item[] = [
  { id: '1', name: 'Ballons taille 5', category: 'Ballons', location: 'Local matériel', quantity: 18, threshold: 5 },
  { id: '2', name: 'Chasubles jaunes', category: 'Tenues', location: 'Armoire A', quantity: 12, threshold: 5 },
  { id: '3', name: 'Cônes de slalom', category: 'Entraînement', location: 'Local matériel', quantity: 4, threshold: 5 },
  { id: '4', name: 'Pompe à ballon', category: 'Ballons', location: 'Local matériel', quantity: 0, threshold: 1 },
  { id: '5', name: 'Drapeaux de corner', category: 'Match', location: 'Abri du terrain', quantity: 4, threshold: 2 },
]

export function readInventory(): Item[] {
  const saved = localStorage.getItem(storageKey)
  if (saved === null) return sampleItems
  const items = JSON.parse(saved)
  if (!Array.isArray(items) || !items.every(isItem)) {
    throw new Error('Données d’inventaire illisibles')
  }
  return items
}

export function writeInventory(items: Item[]) {
  localStorage.setItem(storageKey, JSON.stringify(items))
}

function isItem(value: unknown): value is Item {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Item>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.location === 'string' &&
    item.category !== undefined &&
    categories.includes(item.category) &&
    validQuantity(item.quantity) &&
    validQuantity(item.threshold)
  )
}

export function validQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
