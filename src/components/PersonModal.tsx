import React, { useRef, useState } from 'react'
import { Camera, Plus, Star, Trash2, X } from 'lucide-react'
import { AVATAR_COLORS, COMMON_GROUPS, Person } from '../types'
import { compressPhotoFile, generateId, pickAvatarColor } from '../lib/storage'
import { Avatar } from './Avatar'

interface PersonModalProps {
  initial?: Person | null
  suggestedTags: string[]
  suggestedGroups: string[]
  onSave: (person: Person) => void
  onClose: () => void
}

export const PersonModal: React.FC<PersonModalProps> = ({
  initial,
  suggestedTags,
  suggestedGroups,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(initial?.name ?? '')
  const [nickname, setNickname] = useState(initial?.nickname ?? '')
  const [photoUrl, setPhotoUrl] = useState(initial?.photoUrl ?? '')
  const [avatarColor, setAvatarColor] = useState(
    initial?.avatarColor ?? AVATAR_COLORS[0]
  )
  const [role, setRole] = useState(initial?.role ?? '')
  const [organization, setOrganization] = useState(initial?.organization ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [metContext, setMetContext] = useState(initial?.metContext ?? '')
  const [favorite, setFavorite] = useState(Boolean(initial?.favorite))
  const [groups, setGroups] = useState<string[]>(initial?.groups ?? [])
  const [groupInput, setGroupInput] = useState('')
  const [knowledge, setKnowledge] = useState<string[]>(initial?.knowledge ?? [])
  const [tagInput, setTagInput] = useState('')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [email, setEmail] = useState(initial?.contact?.email ?? '')
  const [phone, setPhone] = useState(initial?.contact?.phone ?? '')
  const [social, setSocial] = useState(initial?.contact?.social ?? '')
  const [photoError, setPhotoError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoError('')
    try {
      const dataUrl = await compressPhotoFile(file)
      setPhotoUrl(dataUrl)
    } catch {
      setPhotoError('Could not process that image. Please try a JPG or PNG.')
    }
  }

  const addTag = (raw: string) => {
    const clean = raw.trim()
    if (!clean) return
    if (!knowledge.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setKnowledge([...knowledge, clean])
    }
    setTagInput('')
  }

  const removeTag = (tag: string) => {
    setKnowledge(knowledge.filter((t) => t !== tag))
  }

  const addGroup = (raw: string) => {
    const clean = raw.trim()
    if (!clean) return
    if (!groups.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      setGroups([...groups, clean])
    }
    setGroupInput('')
  }

  const removeGroup = (group: string) => {
    setGroups(groups.filter((g) => g !== group))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) return

    const now = new Date().toISOString()
    const finalTags = tagInput.trim()
      ? Array.from(new Set([...knowledge, tagInput.trim()]))
      : knowledge
    const finalGroups = groupInput.trim()
      ? Array.from(new Set([...groups, groupInput.trim()]))
      : groups

    const person: Person = {
      id: initial?.id ?? generateId('p'),
      name: cleanName,
      nickname: nickname.trim() || undefined,
      photoUrl: photoUrl || undefined,
      avatarColor: initial ? avatarColor : pickAvatarColor(cleanName),
      role: role.trim() || undefined,
      organization: organization.trim() || undefined,
      location: location.trim() || undefined,
      metContext: metContext.trim() || undefined,
      favorite,
      groups: finalGroups,
      knowledge: finalTags,
      notes: notes.trim(),
      contact: {
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        social: social.trim() || undefined,
      },
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    }
    onSave(person)
  }

  const quickSuggestions = suggestedTags
    .filter(
      (t) =>
        !knowledge.some((k) => k.toLowerCase() === t.toLowerCase()) &&
        (!tagInput || t.toLowerCase().includes(tagInput.toLowerCase()))
    )
    .slice(0, 6)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <strong style={{ fontSize: 15 }}>
            {initial ? `Edit ${initial.name}` : 'Add New Person'}
          </strong>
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
          {/* Face Photo Upload */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Avatar
              name={name || '?'}
              photoUrl={photoUrl}
              color={avatarColor}
              size="lg"
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={14} />
                  {photoUrl ? 'Change face photo' : 'Upload face photo'}
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setPhotoUrl('')}
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoUpload}
              />
              {!photoUrl && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Color:
                  </span>
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 999,
                        background: c,
                        border:
                          avatarColor === c
                            ? '2px solid #fff'
                            : '1px solid transparent',
                        padding: 0,
                      }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
              )}
              {photoError && (
                <span style={{ fontSize: 12, color: '#fda4af' }}>
                  {photoError}
                </span>
              )}
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="p-name">Full Name *</label>
              <input
                id="p-name"
                className="input"
                placeholder="e.g. Jordan Rivera"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="p-nick">Nickname / Goes by</label>
              <input
                id="p-nick"
                className="input"
                placeholder="e.g. Jordy"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="p-role">Role / Title</label>
              <input
                id="p-role"
                className="input"
                placeholder="e.g. Product Manager"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="p-org">Company / Organization</label>
              <input
                id="p-org"
                className="input"
                placeholder="e.g. Acme Corp"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
              />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="p-loc">Location</label>
              <input
                id="p-loc"
                className="input"
                placeholder="e.g. New York, NY"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="p-met">Where / How You Met</label>
              <input
                id="p-met"
                className="input"
                placeholder="e.g. Introduced by Alex at summit"
                value={metContext}
                onChange={(e) => setMetContext(e.target.value)}
              />
            </div>
          </div>

          {/* Favorite & Groups */}
          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label htmlFor="p-groups">Groups (for quick home access)</label>
              <button
                type="button"
                className={`btn btn-sm ${favorite ? 'btn-favorite-active' : 'btn-ghost'}`}
                onClick={() => setFavorite((f) => !f)}
              >
                <Star size={13} fill={favorite ? 'currentColor' : 'none'} />
                {favorite ? 'Favorited' : 'Add to Favorites'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="p-groups"
                className="input"
                placeholder="e.g. Work, Friends, Advisors..."
                value={groupInput}
                onChange={(e) => setGroupInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addGroup(groupInput)
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                onClick={() => addGroup(groupInput)}
              >
                <Plus size={14} />
                Add
              </button>
            </div>
            {groups.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {groups.map((g) => (
                  <span key={g} className="tag-chip active" style={{ paddingRight: 6 }}>
                    {g}
                    <button
                      type="button"
                      onClick={() => removeGroup(g)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'inherit',
                        display: 'inline-flex',
                        padding: 0,
                      }}
                      aria-label={`Remove group ${g}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 4, alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Quick add:</span>
              {Array.from(new Set([...suggestedGroups, ...COMMON_GROUPS]))
                .filter((g) => !groups.some((x) => x.toLowerCase() === g.toLowerCase()))
                .slice(0, 6)
                .map((g) => (
                  <button
                    key={g}
                    type="button"
                    className="tag-chip"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                    onClick={() => addGroup(g)}
                  >
                    + {g}
                  </button>
                ))}
            </div>
          </div>

          {/* What they know */}
          <div className="field">
            <label htmlFor="p-tags">What They Know (skills, expertise, topics)</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="p-tags"
                className="input"
                placeholder="Type a skill or topic and press Enter..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addTag(tagInput)
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                onClick={() => addTag(tagInput)}
              >
                <Plus size={14} />
                Add
              </button>
            </div>
            {knowledge.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {knowledge.map((tag) => (
                  <span
                    key={tag}
                    className="tag-chip active"
                    style={{ paddingRight: 6 }}
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'inherit',
                        display: 'inline-flex',
                        padding: 0,
                      }}
                      aria-label={`Remove ${tag}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {quickSuggestions.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 5,
                  marginTop: 4,
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Quick add:
                </span>
                {quickSuggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="tag-chip"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                    onClick={() => addTag(tag)}
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="p-notes">Relevant Info & Facts to Remember</label>
            <textarea
              id="p-notes"
              className="textarea"
              placeholder="Personal details, preferences, conversation highlights, family names, coffee order..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="p-email">Email</label>
              <input
                id="p-email"
                type="email"
                className="input"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="p-phone">Phone</label>
              <input
                id="p-phone"
                className="input"
                placeholder="+1 (555) 000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-social">Social / Website</label>
            <input
              id="p-social"
              className="input"
              placeholder="e.g. @handle or linkedin.com/in/..."
              value={social}
              onChange={(e) => setSocial(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {initial ? 'Save Changes' : 'Create Profile'}
          </button>
        </div>
      </form>
    </div>
  )
}
