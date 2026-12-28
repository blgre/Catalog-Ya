import { DatabaseState, Person } from '../types'

const DB_NAME = 'catalog_ya_db'
const DB_VERSION = 1
const STATE_STORE = 'state'
const PHOTO_STORE = 'photos'
const STATE_KEY = 'main'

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
