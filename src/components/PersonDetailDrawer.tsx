import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Edit3,
  Link2,
  Mail,
  MapPin,
  Network,
  Phone,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import {
  CLOSENESS_LEVELS,
  CLOSENESS_MAP,
  ClosenessLevel,
  COMMON_RELATIONSHIP_LABELS,
  Person,
  Relationship,
  RelationshipDirection,
} from '../types'
import { generateId, getInitials, ResolvedConnection } from '../lib/storage'
import { Avatar } from './Avatar'

interface PersonDetailDrawerProps {
  person: Person
  allPeople: Person[]
  connections: ResolvedConnection[]
  onClose: () => void
  onEdit: (person: Person) => void
  onToggleFavorite: (personId: string) => void
  onDelete: (personId: string) => void
  onSelectPerson: (personId: string) => void
  onAddRelationship: (rel: Relationship) => void
  onUpdateRelationship: (rel: Relationship) => void
  onDeleteRelationship: (relId: string) => void
  onFocusInGraph: (personId: string) => void
  onFilterByTag: (tag: string) => void
}

export const PersonDetailDrawer: React.FC<PersonDetailDrawerProps> = ({
  person,
  allPeople,
  connections,
  onClose,
  onEdit,
  onToggleFavorite,
  onDelete,
  onSelectPerson,
  onAddRelationship,
  onUpdateRelationship,
  onDeleteRelationship,
  onFocusInGraph,
  onFilterByTag,
}) => {
  const [showLinkForm, setShowLinkForm] = useState(false)
  const [targetId, setTargetId] = useState('')
  const [closeness, setCloseness] = useState<ClosenessLevel>('familiar')
  const [direction, setDirection] = useState<RelationshipDirection>('mutual')
  const [label, setLabel] = useState('Coworker')
  const [context, setContext] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const connectedIds = useMemo(
    () => new Set(connections.map((c) => c.otherPerson.id)),
    [connections]
  )

  const availableToLink = useMemo(
    () =>
      allPeople
        .filter((p) => p.id !== person.id && !connectedIds.has(p.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allPeople, person.id, connectedIds]
  )

  const sortedConnections = useMemo(
    () =>
      [...connections].sort(
        (a, b) =>
          CLOSENESS_MAP[b.relationship.closeness].rank -
          CLOSENESS_MAP[a.relationship.closeness].rank
      ),
    [connections]
  )

  const handleCreateLink = (e: React.FormEvent) => {
    e.preventDefault()
    const chosenTarget = targetId || availableToLink[0]?.id
    if (!chosenTarget) return

    const newRel: Relationship = {
      id: generateId('r'),
      sourceId: person.id,
      targetId: chosenTarget,
      closeness,
      direction,
      label: label.trim() || 'Knows',
      context: context.trim() || undefined,
      createdAt: new Date().toISOString(),
    }
    onAddRelationship(newRel)
    setShowLinkForm(false)
    setTargetId('')
    setContext('')
    setCloseness('familiar')
    setDirection('mutual')
  }

  const selectedClosenessMeta = CLOSENESS_MAP[closeness]

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${person.favorite ? 'btn-favorite-active' : ''}`}
              onClick={() => onToggleFavorite(person.id)}
              title={person.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
            >
              <Star size={13} fill={person.favorite ? 'currentColor' : 'none'} />
              {person.favorite ? 'Favorite' : 'Favorite'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onEdit(person)}
            >
              <Edit3 size={13} />
              Edit
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFocusInGraph(person.id)}
            >
              <Network size={13} />
              Graph
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close profile"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Header Hero */}
          <div className="person-card-hero" style={{ gap: 18 }}>
            <div
              className="person-portrait person-portrait-drawer"
              style={{
                background: person.photoUrl
                  ? '#1e293b'
                  : `linear-gradient(145deg, ${person.avatarColor}, ${person.avatarColor}bb)`,
              }}
            >
              {person.photoUrl ? (
                <img src={person.photoUrl} alt={person.name} />
              ) : (
                <span>{getInitials(person.name)}</span>
              )}
            </div>
            <div className="person-card-hero-right" style={{ justifyContent: 'flex-end' }}>
              <div className="person-card-identity">
                <h2
                  style={{
                    margin: 0,
                    fontSize: 21,
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {person.name}
                  {person.nickname && (
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 400,
                        color: 'var(--text-muted)',
                        marginLeft: 8,
                      }}
                    >
                      “{person.nickname}”
                    </span>
                  )}
                </h2>
                {(person.role || person.organization) && (
                  <div
                    style={{
                      fontSize: 13.5,
                      color: 'var(--text-secondary)',
                      marginTop: 4,
                    }}
                  >
                    {[person.role, person.organization].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              {person.location && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                    marginTop: 8,
                  }}
                >
                  <MapPin size={13} />
                  {person.location}
                </div>
              )}
              {(person.groups?.length ?? 0) > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                  {person.groups!.map((g) => (
                    <span key={g} className="group-mini-badge">
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* What They Know */}
          <div>
            <div className="section-label">
              <span>What They Know</span>
              <span style={{ fontWeight: 400, textTransform: 'none' }}>
                Click a tag to find others
              </span>
            </div>
            {person.knowledge.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {person.knowledge.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="tag-chip active"
                    onClick={() => onFilterByTag(tag)}
                  >
                    <Sparkles size={11} />
                    {tag}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No expertise or topics added yet.
              </div>
            )}
          </div>

          {/* Relevant Info & Notes */}
          <div>
            <div className="section-label">Relevant Info & Notes</div>
            <div className="notes-box">
              {person.notes || (
                <span style={{ color: 'var(--text-muted)' }}>
                  No notes yet. Click Edit Profile to jot down helpful details to remember.
                </span>
              )}
            </div>
          </div>

          {/* Quick Details */}
          {(person.metContext ||
            person.contact?.email ||
            person.contact?.phone ||
            person.contact?.social) && (
            <div className="info-grid">
              {person.metContext && (
                <div className="info-tile" style={{ gridColumn: '1 / -1' }}>
                  <div className="info-tile-label">Where / How You Met</div>
                  <div className="info-tile-value">{person.metContext}</div>
                </div>
              )}
              {person.contact?.email && (
                <div className="info-tile">
                  <div className="info-tile-label">
                    <Mail size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    Email
                  </div>
                  <div className="info-tile-value">{person.contact.email}</div>
                </div>
              )}
              {person.contact?.phone && (
                <div className="info-tile">
                  <div className="info-tile-label">
                    <Phone size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    Phone
                  </div>
                  <div className="info-tile-value">{person.contact.phone}</div>
                </div>
              )}
              {person.contact?.social && (
                <div className="info-tile" style={{ gridColumn: '1 / -1' }}>
                  <div className="info-tile-label">Social / Handle</div>
                  <div className="info-tile-value">{person.contact.social}</div>
                </div>
              )}
            </div>
          )}

          {/* People They Know */}
          <div>
            <div className="section-label">
              <span>People They Know ({sortedConnections.length})</span>
              {!showLinkForm && availableToLink.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setTargetId(availableToLink[0]?.id ?? '')
                    setShowLinkForm(true)
                  }}
                >
                  <Plus size={13} />
                  Link Person
                </button>
              )}
            </div>

            {showLinkForm && (
              <form className="link-form" onSubmit={handleCreateLink} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 13 }}>
                    <Link2 size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                    Add Connection for {person.name.split(' ')[0]}
                  </strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => setShowLinkForm(false)}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="field">
                  <label htmlFor="link-target">Person</label>
                  <select
                    id="link-target"
                    className="select"
                    value={targetId || availableToLink[0]?.id || ''}
                    onChange={(e) => setTargetId(e.target.value)}
                  >
                    {availableToLink.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.organization ? ` (${p.organization})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Awareness / Closeness Level</label>
                  <div className="closeness-picker">
                    {CLOSENESS_LEVELS.map((lvl) => {
                      const active = closeness === lvl.value
                      return (
                        <button
                          key={lvl.value}
                          type="button"
                          className="closeness-option"
                          onClick={() => setCloseness(lvl.value)}
                          style={
                            active
                              ? {
                                  background: lvl.bg,
                                  borderColor: lvl.color,
                                  color: lvl.color,
                                }
                              : undefined
                          }
                        >
                          {lvl.shortLabel}
                        </button>
                      )
                    })}
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {selectedClosenessMeta.description}
                  </span>
                </div>

                <div className="field-row">
                  <div className="field">
                    <label>Direction</label>
                    <select
                      className="select"
                      value={direction}
                      onChange={(e) =>
                        setDirection(e.target.value as RelationshipDirection)
                      }
                    >
                      <option value="mutual">Mutual (both know each other)</option>
                      <option value="one_way">
                        One-way ({person.name.split(' ')[0]} knows of them)
                      </option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="link-label">Relationship Label</label>
                    <input
                      id="link-label"
                      className="input"
                      list="rel-labels"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="e.g. Coworker, Friend"
                    />
                    <datalist id="rel-labels">
                      {COMMON_RELATIONSHIP_LABELS.map((l) => (
                        <option key={l} value={l} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="link-ctx">Context (optional)</label>
                  <input
                    id="link-ctx"
                    className="input"
                    value={context}
                    onChange={(e) => setContext(e.target.value)}
                    placeholder="e.g. Worked together at Acme, or met at conference"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setShowLinkForm(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-primary">
                    Save Link
                  </button>
                </div>
              </form>
            )}

            {sortedConnections.length === 0 ? (
              <div
                style={{
                  background: 'var(--bg-app)',
                  border: '1px dashed var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 18,
                  textAlign: 'center',
                  fontSize: 13,
                  color: 'var(--text-muted)',
                }}
              >
                No people linked yet. Link someone to track whether they’re cognizant of or close with each other.
              </div>
            ) : (
              <div className="connection-list">
                {sortedConnections.map(({ relationship, otherPerson, perspective }) => {
                  const meta = CLOSENESS_MAP[relationship.closeness]
                  return (
                    <div key={relationship.id} className="connection-item">
                      <div className="connection-top">
                        <button
                          type="button"
                          className="connection-person-btn"
                          onClick={() => onSelectPerson(otherPerson.id)}
                        >
                          <Avatar
                            name={otherPerson.name}
                            photoUrl={otherPerson.photoUrl}
                            color={otherPerson.avatarColor}
                            size="sm"
                            ringColor={meta.color}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div className="connection-name">{otherPerson.name}</div>
                            <div className="connection-sub">
                              {[otherPerson.role, otherPerson.organization]
                                .filter(Boolean)
                                .join(' · ') || 'View profile'}
                            </div>
                          </div>
                        </button>

                        <select
                          aria-label={`Change closeness with ${otherPerson.name}`}
                          value={relationship.closeness}
                          onChange={(e) =>
                            onUpdateRelationship({
                              ...relationship,
                              closeness: e.target.value as ClosenessLevel,
                            })
                          }
                          className="closeness-badge"
                          style={{
                            background: meta.bg,
                            color: meta.color,
                            borderColor: meta.border,
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          {CLOSENESS_LEVELS.map((lvl) => (
                            <option
                              key={lvl.value}
                              value={lvl.value}
                              style={{ background: '#121620', color: '#f1f5f9' }}
                            >
                              {lvl.shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="connection-meta-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {perspective === 'mutual' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                color: '#cbd5e1',
                              }}
                              title="Mutual connection"
                            >
                              <ArrowLeftRight size={12} />
                              Mutual
                            </span>
                          )}
                          {perspective === 'outgoing' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                color: '#94a3b8',
                              }}
                              title="One-way awareness"
                            >
                              <ArrowRight size={12} />
                              {person.name.split(' ')[0]} knows of {otherPerson.name.split(' ')[0]}
                            </span>
                          )}
                          {perspective === 'incoming' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                color: '#94a3b8',
                              }}
                              title="One-way awareness"
                            >
                              <ArrowLeft size={12} />
                              {otherPerson.name.split(' ')[0]} knows of {person.name.split(' ')[0]}
                            </span>
                          )}
                          <span style={{ opacity: 0.4 }}>·</span>
                          <span>{relationship.label}</span>
                        </div>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '2px 6px', color: 'var(--text-muted)' }}
                          onClick={() => onDeleteRelationship(relationship.id)}
                          title="Remove link"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>

                      {relationship.context && (
                        <div className="connection-context">{relationship.context}</div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Danger Zone */}
          <div
            style={{
              paddingTop: 16,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {!confirmDelete ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ color: '#fda4af' }}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={13} />
                Delete Profile
              </button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12.5, color: '#fda4af' }}>
                  Delete {person.name} and all links?
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onDelete(person.id)}
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
