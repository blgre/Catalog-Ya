import { Person, Relationship } from '../types'
import { generateId, pickAvatarColor } from './storage'

export interface ParsedLinkedInContact {
  firstName: string
  lastName: string
  fullName: string
  url?: string
  email?: string
  company?: string
  position?: string
  connectedOn?: string
}

/**
 * Minimal RFC-4180 CSV parser handling quoted fields, escaped quotes (""),
 * and CRLF/LF line endings.
 */
function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    const next = clean[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(cell.trim())
        cell = ''
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim())
        rows.push(row)
        row = []
        cell = ''
        i++
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim())
        rows.push(row)
        row = []
        cell = ''
      } else {
        cell += ch
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    rows.push(row)
  }

  return rows
}

/**
 * Parses a LinkedIn Connections.csv export (automatically skipping LinkedIn's
 * 3-line Notes preamble before the actual header row).
 */
export function parseLinkedInCsv(csvText: string): ParsedLinkedInContact[] {
  const rows = parseCsvRows(csvText)
  const headerIdx = rows.findIndex((r) => {
    const lower = r.map((c) => c.toLowerCase())
    return (
      lower.includes('first name') &&
      (lower.includes('last name') || lower.includes('company'))
    )
  })

  if (headerIdx === -1) {
    throw new Error(
      'Could not find LinkedIn columns ("First Name", "Last Name", "Company"). Please upload a Connections.csv exported from LinkedIn.'
    )
  }

  const headers = rows[headerIdx].map((h) => h.toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const idxFirst = col('first name')
  const idxLast = col('last name')
  const idxUrl = col('url')
  const idxEmail = col('email address')
  const idxCompany = col('company')
  const idxPosition = col('position')
  const idxConnected = col('connected on')

  const contacts: ParsedLinkedInContact[] = []

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i]
    if (!r || r.every((c) => !c)) continue

    const firstName = idxFirst >= 0 ? (r[idxFirst] ?? '') : ''
    const lastName = idxLast >= 0 ? (r[idxLast] ?? '') : ''
    const fullName = `${firstName} ${lastName}`.trim()
    if (!fullName) continue

    contacts.push({
      firstName,
      lastName,
      fullName,
      url: idxUrl >= 0 && r[idxUrl] ? r[idxUrl] : undefined,
      email: idxEmail >= 0 && r[idxEmail] ? r[idxEmail] : undefined,
      company: idxCompany >= 0 && r[idxCompany] ? r[idxCompany] : undefined,
      position: idxPosition >= 0 && r[idxPosition] ? r[idxPosition] : undefined,
      connectedOn:
        idxConnected >= 0 && r[idxConnected] ? r[idxConnected] : undefined,
    })
  }

  return contacts
}

export function isDuplicateContact(
  contact: ParsedLinkedInContact,
  existingPeople: Person[]
): boolean {
  const nameLower = contact.fullName.toLowerCase()
  const urlLower = contact.url?.toLowerCase().replace(/\/+$/, '')

  return existingPeople.some((p) => {
    if (p.name.trim().toLowerCase() === nameLower) return true
    if (urlLower && p.contact?.social) {
      const socialLower = p.contact.social.toLowerCase().replace(/\/+$/, '')
      if (socialLower === urlLower) return true
    }
    return false
  })
}

export function buildLinkedInImportBatch(
  contacts: ParsedLinkedInContact[],
  existingPeople: Person[],
  options: {
    groupName: string
    skipDuplicates: boolean
    autoLinkSameCompany: boolean
  }
): { newPeople: Person[]; newRelationships: Relationship[]; skippedCount: number } {
  const now = new Date().toISOString()
  const newPeople: Person[] = []
  let skippedCount = 0
  const groupClean = options.groupName.trim()

  const seenNames = new Set(existingPeople.map((p) => p.name.trim().toLowerCase()))

  for (const c of contacts) {
    const dup =
      isDuplicateContact(c, existingPeople) ||
      seenNames.has(c.fullName.toLowerCase())

    if (dup && options.skipDuplicates) {
      skippedCount++
      continue
    }

    seenNames.add(c.fullName.toLowerCase())

    const person: Person = {
      id: generateId('p'),
      name: c.fullName,
      avatarColor: pickAvatarColor(c.fullName),
      role: c.position,
      organization: c.company,
      metContext: c.connectedOn
        ? `Connected on LinkedIn · ${c.connectedOn}`
        : 'Imported from LinkedIn',
      favorite: false,
      groups: groupClean ? [groupClean] : [],
      knowledge: [],
      notes: '',
      contact: {
        email: c.email,
        social: c.url,
      },
      createdAt: now,
      updatedAt: now,
    }
    newPeople.push(person)
  }

  const newRelationships: Relationship[] = []

  if (options.autoLinkSameCompany && newPeople.length > 1) {
    // Group newly imported people by normalized company (cap per company to avoid massive cliques)
    const byCompany = new Map<string, Person[]>()
    for (const p of newPeople) {
      const org = p.organization?.trim().toLowerCase()
      if (!org || org === 'self-employed' || org === 'freelance') continue
      const list = byCompany.get(org) ?? []
      list.push(p)
      byCompany.set(org, list)
    }

    for (const members of byCompany.values()) {
      if (members.length < 2 || members.length > 12) continue
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          newRelationships.push({
            id: generateId('r'),
            sourceId: members[i].id,
            targetId: members[j].id,
            closeness: 'cognizant',
            direction: 'mutual',
            label: 'Same Company',
            context: `Both at ${members[i].organization}`,
            createdAt: now,
          })
        }
      }
    }
  }

  return { newPeople, newRelationships, skippedCount }
}

export const SAMPLE_LINKEDIN_CSV = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Avery,Kim,https://www.linkedin.com/in/averykim,avery@lumina.ai,"Lumina AI",Founding Engineer,14 Nov 2025
Liam,O'Connor,https://www.linkedin.com/in/liamoconnor,,"Lumina AI",Product Designer,02 Dec 2025
Nadia,Benali,https://www.linkedin.com/in/nadiabenali,nadia@atlasventures.co,"Atlas Ventures",Principal,19 Jan 2026
`
