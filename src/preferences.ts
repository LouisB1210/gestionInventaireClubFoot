export type Layout = 'table' | 'cards'

export interface Filters {
  query: string
  category: string
  stock: string
  location?: string
}

interface Preferences {
  layout: Layout
  favorites: Filters[]
}

const storageKey = 'club-foot-inventory-preferences-v1'

export function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    return {
      layout: saved?.layout === 'cards' ? 'cards' : 'table',
      favorites: Array.isArray(saved?.favorites) ? saved.favorites.filter(isFilter) : [],
    }
  } catch {
    return { layout: 'table', favorites: [] }
  }
}

export function writePreferences(preferences: Preferences) {
  localStorage.setItem(storageKey, JSON.stringify(preferences))
}

function isFilter(value: unknown): value is Filters {
  if (!value || typeof value !== 'object') return false
  const filter = value as Partial<Filters>
  return typeof filter.query === 'string' &&
    typeof filter.category === 'string' &&
    typeof filter.stock === 'string' &&
    (filter.location === undefined || typeof filter.location === 'string')
}
