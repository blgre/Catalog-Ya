import React, { useMemo, useState } from 'react'
import { Check, FolderPlus, Search, X } from 'lucide-react'
import { COMMON_GROUPS, Person } from '../types'
import { Avatar } from './Avatar'

interface GroupModalProps {
  people: Person[]
  existingGroups: string[]
  initialSelectedIds?: string[]
  onSave: (groupName: string, selectedPersonIds: string[], additiveOnly: boolean) => void
  onClose: () => void
}

export const GroupModal: React.FC<GroupModalProps> = ({
  people,
  existingGroups,
  initialSelectedIds,
  onSave,
  onClose,
}) => {
  const fromGraphSelection = (initialSelectedIds?.length ?? 0) > 0
  const [groupName, setGroupName] = useState('')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialSelectedIds ?? [])
  )

  const handlePickExistingGroup = (name: string) => {
    setGroupName(name)
    if (!fromGraphSelection) {
      // Pre-check everyone already in this group so editing membership is effortless
      const lower = name.toLowerCase()
      const members = people
        .filter((p) => (p.groups ?? []).some((g) => g.toLowerCase() === lower))
        .map((p) => p.id)
      setSelectedIds(new Set(members))
    }
  }

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...people].sort((a, b) => {
      const aSel = selectedIds.has(a.id) ? 0 : 1
      const bSel = selectedIds.has(b.id) ? 0 : 1
      if (aSel !== bSel) return aSel - bSel
      return a.name.localeCompare(b.name)
    })
    if (!q) return sorted
    return sorted.filter((p) => {
      const hay = [
        p.name,
        p.nickname,
        p.role,
        p.organization,
        ...(p.groups ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [people, search, selectedIds])

  const togglePerson = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const quickSuggestions = useMemo(() => {
    const merged = Array.from(new Set([...existingGroups, ...COMMON_GROUPS]))
    return merged.slice(0, 8)
  }, [existingGroups])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = groupName.trim()
    if (!clean || selectedIds.size === 0) return
    onSave(clean, Array.from(selectedIds), fromGraphSelection)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <FolderPlus size={18} style={{ color: '#fb923c' }} />
            <strong style={{ fontSize: 15 }}>
              {fromGraphSelection
                ? `Add ${selectedIds.size} Selected People to Group`
                : 'Add Group'}
            </strong>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label htmlFor="group-name-input">Group Name *</label>
            <input
              id="group-name-input"
              className="input"
              placeholder="e.g. Batchmates, Work, Basketball, Founders..."
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              autoFocus
              required
            />
            {quickSuggestions.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 5,
                  marginTop: 6,
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Existing / quick:
                </span>
                {quickSuggestions.map((g) => {
                  const isCurrent =
                    groupName.trim().toLowerCase() === g.toLowerCase()
                  return (
                    <button
                      key={g}
                      type="button"
                      className={`tag-chip ${isCurrent ? 'active' : ''}`}
                      style={{ fontSize: 11, padding: '2px 8px' }}
                      onClick={() => handlePickExistingGroup(g)}
                    >
                      {g}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="field">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label htmlFor="group-people-search">
                Select People ({selectedIds.size} selected)
              </label>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{ padding: '2px 8px', fontSize: 11.5 }}
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear selection
                </button>
              )}
            </div>

            <div className="person-picker-input-wrap">
              <Search size={14} className="person-picker-icon" />
              <input
                id="group-people-search"
                className="input person-picker-input"
                placeholder={`Search ${people.length} people by name, company, or group...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="group-member-list">
              {filteredPeople.length === 0 ? (
                <div className="person-picker-empty">
                  {people.length === 0
                    ? 'Add a few people first, then group them here.'
                    : `No people match “${search}”`}
                </div>
              ) : (
                filteredPeople.map((p) => {
                  const checked = selectedIds.has(p.id)
                  const sub = [p.role, p.organization].filter(Boolean).join(' · ')
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`group-member-row ${checked ? 'selected' : ''}`}
                      onClick={() => togglePerson(p.id)}
                    >
                      <div className={`group-check ${checked ? 'checked' : ''}`}>
                        {checked && <Check size={12} strokeWidth={3} />}
                      </div>
                      <Avatar
                        name={p.name}
                        photoUrl={p.photoUrl}
                        color={p.avatarColor}
                        size="sm"
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="person-picker-name">{p.name}</div>
                        {sub && <div className="person-picker-sub">{sub}</div>}
                      </div>
                      {(p.groups?.length ?? 0) > 0 && (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {p.groups!.slice(0, 2).join(', ')}
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-add-green"
            disabled={!groupName.trim() || selectedIds.size === 0}
            style={
              !groupName.trim() || selectedIds.size === 0
                ? { opacity: 0.5, cursor: 'not-allowed' }
                : undefined
            }
          >
            Save Group ({selectedIds.size})
          </button>
        </div>
      </form>
    </div>
  )
}
