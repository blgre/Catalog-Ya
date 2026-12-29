export type ClosenessLevel =
  | 'cognizant'
  | 'acquaintance'
  | 'familiar'
  | 'close'
  | 'inner_circle'

export type RelationshipDirection = 'mutual' | 'one_way'

export interface PersonContact {
  email?: string
  phone?: string
  social?: string
}

export interface Person {
  id: string
  name: string
  nickname?: string
  photoUrl?: string
  avatarColor: string
  role?: string
  organization?: string
  location?: string
  metContext?: string
  favorite?: boolean
  groups?: string[] // e.g. "Friends", "Work", "Advisors"
  knowledge: string[] // "What they know" — skills, domains, topics
  notes: string // Relevant info, facts to remember
  contact?: PersonContact
  createdAt: string
  updatedAt: string
}

export interface Relationship {
  id: string
  sourceId: string
  targetId: string
  closeness: ClosenessLevel
  direction: RelationshipDirection
  label: string // e.g. "Coworker", "Friend", "Introduced by", "Client"
  context?: string // e.g. "Worked together on Q3 launch"
  createdAt: string
}

export type FolderColorKey =
  | 'aqua'
  | 'blue'
  | 'darkblue'
  | 'generic'
  | 'gray'
  | 'green'
  | 'orange'
  | 'pink'
  | 'red'
  | 'syft'
  | 'violet'
  | 'white'
  | 'yellow'

export interface FolderColorMeta {
  key: FolderColorKey
  label: string
  swatch: string
}

export const FOLDER_COLORS: FolderColorMeta[] = [
  { key: 'aqua', label: 'Aqua', swatch: '#2dd49f' },
  { key: 'blue', label: 'Blue', swatch: '#2e71f0' },
  { key: 'darkblue', label: 'Dark blue', swatch: '#5b63cc' },
  { key: 'generic', label: 'Sky', swatch: '#61c9fa' },
  { key: 'gray', label: 'Gray', swatch: '#aeb6bf' },
  { key: 'green', label: 'Green', swatch: '#74eb42' },
  { key: 'orange', label: 'Orange', swatch: '#ffa929' },
  { key: 'pink', label: 'Pink', swatch: '#ff56b6' },
  { key: 'red', label: 'Red', swatch: '#fc4949' },
  { key: 'syft', label: 'Syft', swatch: '#b63ec9' },
  { key: 'violet', label: 'Violet', swatch: '#bc5eff' },
  { key: 'white', label: 'White', swatch: '#edf1f5' },
  { key: 'yellow', label: 'Yellow', swatch: '#ffd633' },
]

export interface SuperGroup {
  id: string
  name: string
  color?: FolderColorKey
  groups: string[]
}

export interface GraphNodeCoord {
  x: number
  y: number
}

export interface DatabaseState {
  version: 1
  people: Person[]
  relationships: Relationship[]
  folderColors?: Record<string, FolderColorKey>
  superGroups?: SuperGroup[]
  graphPositions?: Record<string, GraphNodeCoord>
  isSampleData?: boolean
}

export interface ClosenessMeta {
  value: ClosenessLevel
  label: string
  shortLabel: string
  description: string
  rank: number
  color: string
  bg: string
  border: string
  lineWidth: number
  dashed: boolean
}

export const CLOSENESS_LEVELS: ClosenessMeta[] = [
  {
    value: 'cognizant',
    label: 'Cognizant / Aware of',
    shortLabel: 'Cognizant',
    description: 'Knows of each other or has heard of them, minimal direct interaction',
    rank: 1,
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.14)',
    border: 'rgba(100, 116, 139, 0.35)',
    lineWidth: 1.5,
    dashed: true,
  },
  {
    value: 'acquaintance',
    label: 'Acquaintance',
    shortLabel: 'Acquaintance',
    description: 'Have met and spoken, occasional contact',
    rank: 2,
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.14)',
    border: 'rgba(59, 130, 246, 0.35)',
    lineWidth: 2,
    dashed: false,
  },
  {
    value: 'familiar',
    label: 'Knows Well',
    shortLabel: 'Knows Well',
    description: 'Regular contact, comfortable working or hanging out',
    rank: 3,
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    border: 'rgba(6, 182, 212, 0.35)',
    lineWidth: 2.75,
    dashed: false,
  },
  {
    value: 'close',
    label: 'Close',
    shortLabel: 'Close',
    description: 'Strong trust and frequent interaction',
    rank: 4,
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(139, 92, 246, 0.4)',
    lineWidth: 3.5,
    dashed: false,
  },
  {
    value: 'inner_circle',
    label: 'Inner Circle',
    shortLabel: 'Inner Circle',
    description: 'Confidant, very close friend, family, or core partner',
    rank: 5,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
    lineWidth: 4.5,
    dashed: false,
  },
]

export const CLOSENESS_MAP: Record<ClosenessLevel, ClosenessMeta> =
  CLOSENESS_LEVELS.reduce(
    (acc, item) => {
      acc[item.value] = item
      return acc
    },
    {} as Record<ClosenessLevel, ClosenessMeta>
  )

export const AVATAR_COLORS = [
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
]

export const COMMON_RELATIONSHIP_LABELS = [
  'Coworker',
  'Friend',
  'Client',
  'Introduced by',
  'Mentor',
  'Family',
  'Co-founder',
  'Neighbor',
  'Collaborator',
  'Same Community',
]

export const COMMON_GROUPS = [
  'Work',
  'Friends',
  'Family',
  'Founders',
  'Advisors',
  'Clients',
  'Creative',
  'Community',
]
