import { DatabaseState, GraphNodeCoord, Person } from '../types'

const DB_NAME = 'catalog_ya_db'
const DB_VERSION = 2
const STATE_STORE = 'state'
const PHOTO_STORE = 'photos'
const GRAPH_STORE = 'graph_positions'
const STATE_KEY = 'main'
const GRAPH_KEY = 'layout_v1'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STATE_STORE)) {
        db.createObjectStore(STATE_STORE)
      }
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        db.createObjectStore(PHOTO_STORE)
      }
      if (!db.objectStoreNames.contains(GRAPH_STORE)) {
        db.createObjectStore(GRAPH_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',')
  const mimeMatch = header.match(/data:([^;]+);/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read photo blob'))
    reader.readAsDataURL(blob)
  })
}

// Keep track of object URLs we created so we don't leak memory
const activeObjectUrls = new Map<string, string>()

export function registerPhotoObjectUrl(personId: string, blob: Blob): string {
  const prev = activeObjectUrls.get(personId)
  if (prev) URL.revokeObjectURL(prev)
  const url = URL.createObjectURL(blob)
  activeObjectUrls.set(personId, url)
  return url
}

export function revokePhotoObjectUrl(personId: string): void {
  const prev = activeObjectUrls.get(personId)
  if (prev) {
    URL.revokeObjectURL(prev)
    activeObjectUrls.delete(personId)
  }
}

export async function savePhotoBlob(personId: string, blob: Blob): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite')
    tx.objectStore(PHOTO_STORE).put(blob, personId)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Failed to save photo blob'))
    }
  })
}

export async function deletePhotoBlob(personId: string): Promise<void> {
  revokePhotoObjectUrl(personId)
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite')
    tx.objectStore(PHOTO_STORE).delete(personId)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Failed to delete photo blob'))
    }
  })
}

export async function getPhotoBlob(personId: string): Promise<Blob | undefined> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readonly')
    const req = tx.objectStore(PHOTO_STORE).get(personId)
    req.onsuccess = () => {
      db.close()
      resolve(req.result as Blob | undefined)
    }
    req.onerror = () => {
      db.close()
      reject(req.error ?? new Error('Failed to read photo blob'))
    }
  })
}

export async function getAllPhotoBlobs(): Promise<Map<string, Blob>> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const map = new Map<string, Blob>()
    const tx = db.transaction(PHOTO_STORE, 'readonly')
    const req = tx.objectStore(PHOTO_STORE).openCursor()
    req.onsuccess = () => {
      const cursor = req.result
      if (cursor) {
        map.set(String(cursor.key), cursor.value as Blob)
        cursor.continue()
      } else {
        db.close()
        resolve(map)
      }
    }
    req.onerror = () => {
      db.close()
      reject(req.error ?? new Error('Failed to list photo blobs'))
    }
  })
}

interface StoredPerson extends Omit<Person, 'photoUrl'> {
  hasPhoto?: boolean
  photoUrl?: string // only preserved if external http(s) URL
}

interface StoredDatabaseState {
  version: 1
  people: StoredPerson[]
  relationships: DatabaseState['relationships']
  folderColors?: DatabaseState['folderColors']
  superGroups?: DatabaseState['superGroups']
  graphPositions?: DatabaseState['graphPositions']
  isSampleData?: boolean
}

/**
 * Loads DatabaseState from IndexedDB and hydrates any binary photo blobs
 * into zero-copy Object URLs. Returns null if IndexedDB has no saved state yet.
 */
export async function loadStateFromIndexedDb(): Promise<DatabaseState | null> {
  const db = await openDb()
  const stored = await new Promise<StoredDatabaseState | undefined>((resolve, reject) => {
    const tx = db.transaction(STATE_STORE, 'readonly')
    const req = tx.objectStore(STATE_STORE).get(STATE_KEY)
    req.onsuccess = () => resolve(req.result as StoredDatabaseState | undefined)
    req.onerror = () => reject(req.error)
  })
  db.close()

  if (!stored || !Array.isArray(stored.people) || !Array.isArray(stored.relationships)) {
    return null
  }

  const photoBlobs = await getAllPhotoBlobs()
  const hydratedPeople: Person[] = stored.people.map((p) => {
    const blob = photoBlobs.get(p.id)
    const { hasPhoto: _hp, ...rest } = p
    return {
      ...rest,
      favorite: Boolean(rest.favorite),
      groups: Array.isArray(rest.groups) ? rest.groups : [],
      photoUrl: blob ? registerPhotoObjectUrl(p.id, blob) : rest.photoUrl,
    }
  })

  return {
    version: 1,
    people: hydratedPeople,
    relationships: stored.relationships,
    folderColors: stored.folderColors,
    superGroups: stored.superGroups,
    graphPositions: stored.graphPositions,
    isSampleData: stored.isSampleData,
  }
}

/**
 * Saves DatabaseState to IndexedDB. Any inline base64 data URLs are converted
 * into compact binary Blobs in the `photos` store; orphaned photos are cleaned up.
 */
export async function saveStateToIndexedDb(state: DatabaseState): Promise<void> {
  const db = await openDb()

  // Extract any new base64 photos before opening transaction
  const blobsToWrite: { id: string; blob: Blob }[] = []
  const validPhotoIds = new Set<string>()

  const lightweightPeople: StoredPerson[] = state.people.map((p) => {
    const { photoUrl, ...rest } = p
    if (!photoUrl) {
      return { ...rest, hasPhoto: false }
    }
    if (photoUrl.startsWith('data:image/')) {
      blobsToWrite.push({ id: p.id, blob: dataUrlToBlob(photoUrl) })
      validPhotoIds.add(p.id)
      return { ...rest, hasPhoto: true }
    }
    if (photoUrl.startsWith('blob:')) {
      validPhotoIds.add(p.id)
      return { ...rest, hasPhoto: true }
    }
    // External http(s) URL
    return { ...rest, photoUrl }
  })

  const storedState: StoredDatabaseState = {
    version: 1,
    people: lightweightPeople,
    relationships: state.relationships,
    folderColors: state.folderColors,
    superGroups: state.superGroups,
    graphPositions: state.graphPositions,
    isSampleData: state.isSampleData,
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STATE_STORE, PHOTO_STORE], 'readwrite')
    tx.objectStore(STATE_STORE).put(storedState, STATE_KEY)

    const photoStore = tx.objectStore(PHOTO_STORE)
    for (const item of blobsToWrite) {
      photoStore.put(item.blob, item.id)
    }

    // Prune photos belonging to deleted people or removed portraits
    const cursorReq = photoStore.openCursor()
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result
      if (cursor) {
        const key = String(cursor.key)
        if (!validPhotoIds.has(key)) {
          cursor.delete()
          revokePhotoObjectUrl(key)
        }
        cursor.continue()
      }
    }

    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Failed to save to IndexedDB'))
    }
  })
}

interface PackedGraphLayout {
  ids: string[]
  coords: Float32Array
}

/**
 * Saves graph node positions in a dedicated binary IndexedDB store using a
 * packed Float32Array (8 bytes per node). Never touches the main people/photos
 * stores and avoids JSON serialization overhead at 100-1000+ nodes.
 */
export async function saveGraphPositionsBinary(
  positions: Map<string, GraphNodeCoord> | Record<string, GraphNodeCoord>
): Promise<void> {
  const entries: [string, GraphNodeCoord][] =
    positions instanceof Map
      ? Array.from(positions.entries())
      : Object.entries(positions)

  const ids = new Array<string>(entries.length)
  const coords = new Float32Array(entries.length * 2)
  for (let i = 0; i < entries.length; i++) {
    ids[i] = entries[i][0]
    coords[i * 2] = entries[i][1].x
    coords[i * 2 + 1] = entries[i][1].y
  }

  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(GRAPH_STORE, 'readwrite')
    tx.objectStore(GRAPH_STORE).put({ ids, coords } as PackedGraphLayout, GRAPH_KEY)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Failed to save graph layout'))
    }
  })
}

/**
 * Loads packed Float32Array graph coordinates in O(N) with zero JSON parsing.
 */
export async function loadGraphPositionsBinary(): Promise<Map<string, GraphNodeCoord>> {
  const map = new Map<string, GraphNodeCoord>()
  const db = await openDb()
  const packed = await new Promise<PackedGraphLayout | undefined>((resolve, reject) => {
    const tx = db.transaction(GRAPH_STORE, 'readonly')
    const req = tx.objectStore(GRAPH_STORE).get(GRAPH_KEY)
    req.onsuccess = () => resolve(req.result as PackedGraphLayout | undefined)
    req.onerror = () => reject(req.error)
  })
  db.close()

  if (packed && Array.isArray(packed.ids) && packed.coords instanceof Float32Array) {
    const len = Math.min(packed.ids.length, Math.floor(packed.coords.length / 2))
    for (let i = 0; i < len; i++) {
      const x = packed.coords[i * 2]
      const y = packed.coords[i * 2 + 1]
      if (Number.isFinite(x) && Number.isFinite(y)) {
        map.set(packed.ids[i], { x, y })
      }
    }
  }
  return map
}

export async function clearGraphPositionsBinary(): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(GRAPH_STORE, 'readwrite')
    tx.objectStore(GRAPH_STORE).delete(GRAPH_KEY)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Failed to clear graph layout'))
    }
  })
}
