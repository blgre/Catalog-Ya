import React from 'react'
import { Star, Users } from 'lucide-react'
import { Person } from '../types'
import { getInitials, ResolvedConnection } from '../lib/storage'
import { Avatar } from './Avatar'

interface PersonCardProps {
  person: Person
  connections: ResolvedConnection[]
  selected: boolean
  onSelect: () => void
  onToggleFavorite: (personId: string) => void
}

export const PersonCard: React.FC<PersonCardProps> = ({
  person,
  connections,
  selected,
  onSelect,
  onToggleFavorite,
}) => {
  const subtitle = [person.role, person.organization].filter(Boolean).join(' · ')

  return (
    <div
      role="button"
      tabIndex={0}
      className={`person-card ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
    >
      <div className="person-card-chrome">
        <div className="person-card-chrome-left">
          {(person.groups?.length ?? 0) > 0 ? (
            person.groups!.slice(0, 3).map((g) => (
              <span key={g} className="group-mini-badge">
                {g}
              </span>
            ))
          ) : (
            <span className="person-card-chrome-label">Contact Profile</span>
          )}
        </div>
        <button
          type="button"
          className={`star-btn ${person.favorite ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            onToggleFavorite(person.id)
          }}
          title={person.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
          aria-label={person.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
        >
          <Star size={16} fill={person.favorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="person-card-body">
        <div className="person-card-hero">
          <div className="person-portrait-frame">
            <div
              className="person-portrait"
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
          </div>

          <div className="person-card-hero-right">
            <div className="person-card-identity">
              <div className="person-card-name">
                <span>{person.name}</span>
                {person.nickname && (
                  <span className="person-card-nickname">“{person.nickname}”</span>
                )}
              </div>
              {subtitle ? (
                <div className="person-card-role">{subtitle}</div>
              ) : (
                <div className="person-card-role" style={{ opacity: 0.55 }}>
                  No role added
                </div>
              )}
            </div>
          </div>
        </div>

        {person.knowledge.length > 0 && (
          <div className="person-card-tags">
            {person.knowledge.slice(0, 5).map((tag) => (
              <span key={tag} className="knowledge-pill">
                {tag}
              </span>
            ))}
            {person.knowledge.length > 5 && (
              <span className="knowledge-pill" style={{ opacity: 0.7 }}>
                +{person.knowledge.length - 5}
              </span>
            )}
          </div>
        )}

        {person.notes && <div className="person-card-notes">{person.notes}</div>}
      </div>

      <div className="person-card-footer">
        <div className="person-card-links-meta">
          <Users size={14} />
          <span>
            {connections.length === 0
              ? 'No links yet'
              : `${connections.length} ${connections.length === 1 ? 'person' : 'people'} linked`}
          </span>
        </div>

        {connections.length > 0 && (
          <div className="avatar-stack">
            {connections.slice(0, 5).map((c) => (
              <Avatar
                key={c.relationship.id}
                name={c.otherPerson.name}
                photoUrl={c.otherPerson.photoUrl}
                color={c.otherPerson.avatarColor}
                size="xs"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
