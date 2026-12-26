import { AVATAR_COLORS, DatabaseState, Person, Relationship } from '../types'
import { SAMPLE_DATABASE } from './sampleData'

const STORAGE_KEY = 'person_database_v1'

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export function pickAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function loadDatabase(): DatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return SAMPLE_DATABASE
    }
    const parsed = JSON.parse(raw) as DatabaseState
    if (
      parsed &&
      Array.isArray(parsed.people) &&
      Array.isArray(parsed.relationships)
    ) {
      // If stored state is untouched sample data from an older schema without groups/favorites, refresh sample fields
      if (
        parsed.isSampleData &&
        parsed.people.every((p) => p.favorite === undefined && !p.groups)
      ) {
        return SAMPLE_DATABASE
      }
      return {
        ...parsed,
        people: parsed.people.map((p) => ({
          ...p,
          favorite: Boolean(p.favorite),
          groups: Array.isArray(p.groups) ? p.groups : [],
        })),
      }
    }
  } catch {
    // Fallback to sample data if storage is corrupted
  }
  return SAMPLE_DATABASE
}

export function saveDatabase(state: DatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch (err) {
    console.error('Failed to save database to localStorage:', err)
  }
}

export function exportDatabaseJson(state: DatabaseState): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      people: state.people,
      relationships: state.relationships,
    },
    null,
    2
  )
}

export function parseImportedDatabase(jsonText: string): DatabaseState {
  const parsed = JSON.parse(jsonText)
  if (!parsed || !Array.isArray(parsed.people) || !Array.isArray(parsed.relationships)) {
    throw new Error('Invalid backup file: expected "people" and "relationships" arrays.')
  }
  return {
    version: 1,
    people: parsed.people,
    relationships: parsed.relationships,
    isSampleData: false,
  }
}

/**
 * Resize and compress an uploaded photo to a 256x256 square JPEG data URL
 * so face photos stay crisp while keeping localStorage light and fast.
 */
export function compressPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image format'))
      img.onload = () => {
        const size = 400
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas not supported'))
          return
        }
        // Center-crop to square
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export interface ResolvedConnection {
  relationship: Relationship
  otherPerson: Person
  /**
   * 'mutual': both know each other
   * 'outgoing': this person knows / is cognizant of otherPerson
   * 'incoming': otherPerson knows / is cognizant of this person
   */
  perspective: 'mutual' | 'outgoing' | 'incoming'
}

export function getConnectionsForPerson(
  personId: string,
  people: Person[],
  relationships: Relationship[]
): ResolvedConnection[] {
  const peopleById = new Map(people.map((p) => [p.id, p]))
  const results: ResolvedConnection[] = []

  for (const rel of relationships) {
    if (rel.sourceId === personId) {
      const other = peopleById.get(rel.targetId)
      if (other) {
        results.push({
          relationship: rel,
          otherPerson: other,
          perspective: rel.direction === 'mutual' ? 'mutual' : 'outgoing',
        })
      }
    } else if (rel.targetId === personId) {
      const other = peopleById.get(rel.sourceId)
      if (other) {
        results.push({
          relationship: rel,
          otherPerson: other,
          perspective: rel.direction === 'mutual' ? 'mutual' : 'incoming',
        })
      }
    }
  }

  return results
}

export function getAllKnowledgeTags(people: Person[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const person of people) {
    for (const tag of person.knowledge) {
      const clean = tag.trim()
      if (!clean) continue
      counts.set(clean, (counts.get(clean) ?? 0) + 1)
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export function getAllGroups(people: Person[]): { group: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const person of people) {
    for (const group of person.groups ?? []) {
      const clean = group.trim()
      if (!clean) continue
      counts.set(clean, (counts.get(clean) ?? 0) + 1)
    }
  }
  return Array.from(counts.entries())
    .map(([group, count]) => ({ group, count }))
    .sort((a, b) => b.count - a.count || a.group.localeCompare(b.group))
}

export function getAllOrganizations(people: Person[]): { org: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const person of people) {
    const clean = person.organization?.trim()
    if (!clean) continue
    counts.set(clean, (counts.get(clean) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([org, count]) => ({ org, count }))
    .sort((a, b) => b.count - a.count || a.org.localeCompare(b.org))
}

const KNOWLEDGE_CATEGORY_RULES: { category: string; keywords: string[] }[] = [
  {
    category: 'Design & Creative',
    keywords: [
      'design',
      'figma',
      'ux',
      'ui',
      'brand',
      'photo',
      'art',
      'video',
      'lighting',
      'research',
      'creative',
      'illustration',
    ],
  },
  {
    category: 'Engineering & Tech',
    keywords: [
      'system',
      'kubernetes',
      'postgres',
      'sql',
      'go',
      'rust',
      'python',
      'react',
      'typescript',
      'code',
      'cloud',
      'devops',
      'ai',
      'ml',
      'security',
      'infra',
    ],
  },
  {
    category: 'Business & Growth',
    keywords: [
      'sales',
      'marketing',
      'growth',
      'seo',
      'content',
      'analytics',
      'fundraising',
      'saas',
      'go-to-market',
      'pricing',
      'hiring',
      'outreach',
      'partnership',
      'finance',
      'product',
    ],
  },
  {
    category: 'Legal & Operations',
    keywords: ['contract', 'law', 'legal', 'ip', 'privacy', 'gdpr', 'incorporation', 'ops', 'hr'],
  },
]

export function categorizeKnowledgeTags(
  tags: { tag: string; count: number }[]
): { category: string; items: { tag: string; count: number }[] }[] {
  const buckets = new Map<string, { tag: string; count: number }[]>()

  for (const item of tags) {
    const lower = item.tag.toLowerCase()
    let matched = 'Other Topics'
    for (const rule of KNOWLEDGE_CATEGORY_RULES) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        matched = rule.category
        break
      }
    }
    const list = buckets.get(matched) ?? []
    list.push(item)
    buckets.set(matched, list)
  }

  const order = [
    ...KNOWLEDGE_CATEGORY_RULES.map((r) => r.category),
    'Other Topics',
  ]

  return order
    .filter((cat) => (buckets.get(cat)?.length ?? 0) > 0)
    .map((cat) => ({
      category: cat,
      items: buckets.get(cat)!,
    }))
}
