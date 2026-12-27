import { Person } from '../types'
import { generateId, pickAvatarColor } from './storage'

export interface ParsedFacebookFriend {
  name: string
  connectedDate?: string
}

/**
 * Facebook exports sometimes double-encode UTF-8 strings as Latin-1.
 * Safely decode when possible.
 */
function fixFacebookEncoding(str: string): string {
  try {
    const bytes = new Uint8Array(str.length)
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i)
      if (code > 255) return str
      bytes[i] = code
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return str
  }
}

/**
 * Parses Facebook's official "Download Your Information" friends JSON
 * (supports `friends_v2`, `friends`, or a plain array of `{ name, timestamp }`).
 */
export function parseFacebookFriendsJson(jsonText: string): ParsedFacebookFriend[] {
  const parsed = JSON.parse(jsonText)
  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.friends_v2)
      ? parsed.friends_v2
      : Array.isArray(parsed?.friends)
        ? parsed.friends
        : []

  if (rawList.length === 0) {
    throw new Error(
      'Could not find a "friends_v2" or "friends" array. Export your friends in JSON format from Facebook Settings → Download your information.'
    )
  }

  const friends: ParsedFacebookFriend[] = []
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue
    const rec = item as { name?: unknown; timestamp?: unknown }
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue

    const name = fixFacebookEncoding(rec.name.trim())
    let connectedDate: string | undefined
    if (typeof rec.timestamp === 'number' && rec.timestamp > 0) {
      const d = new Date(rec.timestamp * 1000)
      if (!Number.isNaN(d.getTime())) {
        connectedDate = d.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      }
    }
    friends.push({ name, connectedDate })
  }

  return friends
}

export function buildFacebookImportBatch(
  friends: ParsedFacebookFriend[],
  existingPeople: Person[],
  options: { groupName: string; skipDuplicates: boolean }
): { newPeople: Person[]; skippedCount: number } {
  const now = new Date().toISOString()
  const seenNames = new Set(existingPeople.map((p) => p.name.trim().toLowerCase()))
  const groupClean = options.groupName.trim()
  const newPeople: Person[] = []
  let skippedCount = 0

  for (const f of friends) {
    const key = f.name.toLowerCase()
    if (seenNames.has(key) && options.skipDuplicates) {
      skippedCount++
      continue
    }
    seenNames.add(key)

    newPeople.push({
      id: generateId('p'),
      name: f.name,
      avatarColor: pickAvatarColor(f.name),
      metContext: f.connectedDate
        ? `Friends on Facebook since ${f.connectedDate}`
        : 'Imported from Facebook',
      favorite: false,
      groups: groupClean ? [groupClean] : [],
      knowledge: [],
      notes: '',
      createdAt: now,
      updatedAt: now,
    })
  }

  return { newPeople, skippedCount }
}

export const SAMPLE_FACEBOOK_JSON = JSON.stringify(
  {
    friends_v2: [
      { name: 'Chloe Morales', timestamp: 1731542400 },
      { name: 'Daniel Okafor', timestamp: 1736899200 },
      { name: 'Mei-Ling Zhou', timestamp: 1742169600 },
    ],
  },
  null,
  2
)
