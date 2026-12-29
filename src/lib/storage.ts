import { AVATAR_COLORS, DatabaseState, Person, Relationship } from '../types'
import { SAMPLE_DATABASE } from './sampleData'
import {
  blobToDataUrl,
  getAllPhotoBlobs,
  loadGraphPositionsBinary,
  loadStateFromIndexedDb,
  registerPhotoObjectUrl,
  saveGraphPositionsBinary,
  savePhotoBlob,
  saveStateToIndexedDb,
} from './indexedDb'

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

/**
 * Primary async loader: reads from IndexedDB first. If IndexedDB is empty,
 * seamlessly migrates any existing localStorage data (including base64 photos)
 * into IndexedDB without losing a single byte.
 */
export async function loadDatabaseAsync(): Promise<DatabaseState> {
  try {
    const idbState = await loadStateFromIndexedDb()
    if (idbState) return idbState

    // Migrate from localStorage (or sample data) into IndexedDB
    const legacy = loadDatabase()
    await saveStateToIndexedDb(legacy)
    const hydrated = await loadStateFromIndexedDb()
    return hydrated ?? legacy
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to localStorage:', err)
    return loadDatabase()
  }
}

/**
 * Primary async saver: persists metadata + binary photo Blobs to IndexedDB.
 */
export async function saveDatabaseAsync(state: DatabaseState): Promise<void> {
  try {
    await saveStateToIndexedDb(state)
  } catch (err) {
    console.error('IndexedDB save failed, trying localStorage fallback:', err)
    saveDatabase(state)
    throw err
  }
}

/**
 * Exports a portable JSON backup with binary photo Blobs converted back
 * to inline base64 data URLs so backups work anywhere.
 */
export async function exportDatabaseJsonAsync(state: DatabaseState): Promise<string> {
  let photoBlobs = new Map<string, Blob>()
  try {
    photoBlobs = await getAllPhotoBlobs()
  } catch {
    // ignore
  }

  const portablePeople = await Promise.all(
    state.people.map(async (p) => {
      const blob = photoBlobs.get(p.id)
      if (blob) {
        const dataUrl = await blobToDataUrl(blob)
        return { ...p, photoUrl: dataUrl }
      }
      return p
    })
  )

  let graphPositionsObj = state.graphPositions
  try {
    const binaryPositions = await loadGraphPositionsBinary()
    if (binaryPositions.size > 0) {
      graphPositionsObj = {}
      binaryPositions.forEach((coord, id) => {
        graphPositionsObj![id] = {
          x: Math.round(coord.x * 10) / 10,
          y: Math.round(coord.y * 10) / 10,
        }
      })
    }
  } catch {
    // ignore
  }

  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      people: portablePeople,
      relationships: state.relationships,
      folderColors: state.folderColors,
      superGroups: state.superGroups,
      graphPositions: graphPositionsObj,
    },
    null,
    2
  )
}

export async function restoreGraphPositionsFromBackup(
  positions?: DatabaseState['graphPositions']
): Promise<void> {
  if (!positions) return
  try {
    await saveGraphPositionsBinary(positions)
  } catch {
    // ignore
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
    folderColors: parsed.folderColors,
    superGroups: Array.isArray(parsed.superGroups) ? parsed.superGroups : undefined,
    graphPositions: parsed.graphPositions,
    isSampleData: false,
  }
}

/**
 * Resize and compress an uploaded photo to a 400x400 square JPEG Blob,
 * store it in IndexedDB when personId is provided, and return a fast Object URL
 * (or base64 data URL fallback).
 */
export function compressPhotoToBlob(file: File): Promise<Blob> {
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
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob)
            else reject(new Error('Could not encode JPEG'))
          },
          'image/jpeg',
          0.82
        )
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export async function compressPhotoFile(file: File, personId?: string): Promise<string> {
  const blob = await compressPhotoToBlob(file)
  if (personId) {
    try {
      await savePhotoBlob(personId, blob)
      return registerPhotoObjectUrl(personId, blob)
    } catch {
      // Fallback to data URL if IndexedDB isn't available
    }
  }
  return blobToDataUrl(blob)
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

/**
 * O(N + E) precomputed adjacency map for every person.
 * Avoids scanning all relationships per rendered card.
 */
export function buildConnectionsMap(
  people: Person[],
  relationships: Relationship[]
): Map<string, ResolvedConnection[]> {
  const peopleById = new Map(people.map((p) => [p.id, p]))
  const map = new Map<string, ResolvedConnection[]>()

  for (const rel of relationships) {
    const source = peopleById.get(rel.sourceId)
    const target = peopleById.get(rel.targetId)
    if (!source || !target) continue

    let srcList = map.get(source.id)
    if (!srcList) {
      srcList = []
      map.set(source.id, srcList)
    }
    srcList.push({
      relationship: rel,
      otherPerson: target,
      perspective: rel.direction === 'mutual' ? 'mutual' : 'outgoing',
    })

    let tgtList = map.get(target.id)
    if (!tgtList) {
      tgtList = []
      map.set(target.id, tgtList)
    }
    tgtList.push({
      relationship: rel,
      otherPerson: source,
      perspective: rel.direction === 'mutual' ? 'mutual' : 'incoming',
    })
  }

  return map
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
