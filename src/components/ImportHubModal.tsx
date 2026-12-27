import React, { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  FileJson,
  FileSpreadsheet,
  Linkedin,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { DatabaseState, Person, Relationship } from '../types'
import {
  buildLinkedInImportBatch,
  isDuplicateContact,
  ParsedLinkedInContact,
  parseLinkedInCsv,
  SAMPLE_LINKEDIN_CSV,
} from '../lib/linkedin'
import {
  buildFacebookImportBatch,
  ParsedFacebookFriend,
  parseFacebookFriendsJson,
  SAMPLE_FACEBOOK_JSON,
} from '../lib/facebook'
import { parseImportedDatabase } from '../lib/storage'

type ImportSource = 'choose' | 'linkedin' | 'facebook'

interface ImportHubModalProps {
  existingPeople: Person[]
  onImportPeople: (
    newPeople: Person[],
    newRelationships: Relationship[],
    summaryText: string
  ) => void
  onRestoreBackup: (state: DatabaseState) => void
  onClose: () => void
}

export const ImportHubModal: React.FC<ImportHubModalProps> = ({
  existingPeople,
  onImportPeople,
  onRestoreBackup,
  onClose,
}) => {
  const [source, setSource] = useState<ImportSource>('choose')

  // LinkedIn state
  const [liContacts, setLiContacts] = useState<ParsedLinkedInContact[]>([])
  const [liFileName, setLiFileName] = useState('')
  const [liGroup, setLiGroup] = useState('LinkedIn')
  const [liSkipDups, setLiSkipDups] = useState(true)
  const [liAutoLink, setLiAutoLink] = useState(false)

  // Facebook state
  const [fbFriends, setFbFriends] = useState<ParsedFacebookFriend[]>([])
  const [fbFileName, setFbFileName] = useState('')
  const [fbGroup, setFbGroup] = useState('Facebook')
  const [fbSkipDups, setFbSkipDups] = useState(true)

  const [error, setError] = useState('')

  const liFileRef = useRef<HTMLInputElement>(null)
  const fbFileRef = useRef<HTMLInputElement>(null)
  const backupFileRef = useRef<HTMLInputElement>(null)

  const existingNames = useMemo(
    () => new Set(existingPeople.map((p) => p.name.trim().toLowerCase())),
    [existingPeople]
  )

  const liSummary = useMemo(() => {
    let duplicates = 0
    for (const c of liContacts) {
      if (isDuplicateContact(c, existingPeople)) duplicates++
    }
    return {
      total: liContacts.length,
      duplicates,
      toImport: liSkipDups ? liContacts.length - duplicates : liContacts.length,
    }
  }, [liContacts, existingPeople, liSkipDups])

  const fbSummary = useMemo(() => {
    let duplicates = 0
    for (const f of fbFriends) {
      if (existingNames.has(f.name.trim().toLowerCase())) duplicates++
    }
    return {
      total: fbFriends.length,
      duplicates,
      toImport: fbSkipDups ? fbFriends.length - duplicates : fbFriends.length,
    }
  }, [fbFriends, existingNames, fbSkipDups])

  const handleLinkedInText = (text: string, name: string) => {
    setError('')
    try {
      const parsed = parseLinkedInCsv(text)
      if (parsed.length === 0) {
        setError('No contacts were found in that CSV file.')
        return
      }
      setLiContacts(parsed)
      setLiFileName(name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse LinkedIn CSV.')
      setLiContacts([])
    }
  }

  const handleFacebookText = (text: string, name: string) => {
    setError('')
    try {
      const parsed = parseFacebookFriendsJson(text)
      if (parsed.length === 0) {
        setError('No friends were found in that JSON file.')
        return
      }
      setFbFriends(parsed)
      setFbFileName(name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse Facebook JSON.')
      setFbFriends([])
    }
  }

  const handleBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const imported = parseImportedDatabase(String(reader.result))
        onRestoreBackup(imported)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid Catalog-Ya backup file.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            {source !== 'choose' && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                style={{ padding: 4 }}
                onClick={() => {
                  setSource('choose')
                  setError('')
                }}
                aria-label="Back to import options"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <strong style={{ fontSize: 15 }}>
              {source === 'choose'
                ? 'Import into Catalog-Ya'
                : source === 'linkedin'
                  ? 'Import LinkedIn Connections'
                  : 'Import Facebook Friends'}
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
          {source === 'choose' && (
            <>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Choose where you want to bring people in from. Everything is parsed locally in your browser.
              </div>

              <div className="import-options-grid">
                <button
                  type="button"
                  className="import-option-card"
                  onClick={() => {
                    setError('')
                    setSource('linkedin')
                  }}
                >
                  <div className="import-option-icon" style={{ background: 'rgba(56, 189, 248, 0.16)', color: '#38bdf8' }}>
                    <Linkedin size={22} />
                  </div>
                  <div className="import-option-body">
                    <div className="import-option-title">LinkedIn</div>
                    <div className="import-option-desc">
                      Upload <code>Connections.csv</code> — imports names, roles, companies, emails &amp; LinkedIn URLs.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="import-option-card"
                  onClick={() => {
                    setError('')
                    setSource('facebook')
                  }}
                >
                  <div className="import-option-icon" style={{ background: 'rgba(96, 165, 250, 0.16)', color: '#60a5fa' }}>
                    <Users size={22} />
                  </div>
                  <div className="import-option-body">
                    <div className="import-option-title">Facebook</div>
                    <div className="import-option-desc">
                      Upload <code>your_friends.json</code> from Meta’s Download Your Information export.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="import-option-card"
                  onClick={() => backupFileRef.current?.click()}
                >
                  <div className="import-option-icon" style={{ background: 'rgba(249, 115, 22, 0.16)', color: '#fb923c' }}>
                    <FileJson size={22} />
                  </div>
                  <div className="import-option-body">
                    <div className="import-option-title">Catalog-Ya JSON Backup</div>
                    <div className="import-option-desc">
                      Restore a previously exported <code>.json</code> backup with all portraits and relationships.
                    </div>
                  </div>
                </button>
              </div>

              <input
                ref={backupFileRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={handleBackupFile}
              />
            </>
          )}

          {source === 'linkedin' && (
            <>
              <div className="import-guide-box">
                <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: 4 }}>
                  How to export from LinkedIn:
                </strong>
                1. LinkedIn → <strong>Settings &amp; Privacy</strong> → <strong>Data privacy</strong>
                <br />
                2. <strong>Get a copy of your data</strong> → check <strong>Connections</strong> → Request archive
                <br />
                3. Select the downloaded <code>Connections.csv</code> below.
              </div>

              <div
                className="linkedin-dropzone"
                onClick={() => liFileRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') liFileRef.current?.click()
                }}
              >
                <FileSpreadsheet size={26} style={{ color: '#38bdf8' }} />
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {liFileName ? `Loaded: ${liFileName}` : 'Choose LinkedIn Connections.csv'}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <span className="btn btn-sm btn-primary">
                    <Upload size={13} />
                    Select CSV
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleLinkedInText(SAMPLE_LINKEDIN_CSV, 'sample-Connections.csv')
                    }}
                  >
                    Try sample CSV
                  </button>
                </div>
                <input
                  ref={liFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    const reader = new FileReader()
                    reader.onload = () => handleLinkedInText(String(reader.result), f.name)
                    reader.readAsText(f)
                    e.target.value = ''
                  }}
                />
              </div>

              {liContacts.length > 0 && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#86efac' }}>
                    <CheckCircle2 size={16} />
                    <span>
                      Found <strong>{liSummary.total}</strong> contacts
                      {liSummary.duplicates > 0 ? ` (${liSummary.duplicates} already in Catalog-Ya)` : ''}
                    </span>
                  </div>

                  <div className="field">
                    <label htmlFor="li-group">Assign to Group</label>
                    <input
                      id="li-group"
                      className="input"
                      value={liGroup}
                      onChange={(e) => setLiGroup(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={liSkipDups}
                        onChange={(e) => setLiSkipDups(e.target.checked)}
                      />
                      <span>Skip contacts already in Catalog-Ya</span>
                    </label>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={liAutoLink}
                        onChange={(e) => setLiAutoLink(e.target.checked)}
                      />
                      <span>Auto-link imported coworkers from the same company as Cognizant</span>
                    </label>
                  </div>

                  <div className="linkedin-preview">
                    <div className="section-label" style={{ marginBottom: 4 }}>
                      <span>Preview (first {Math.min(liContacts.length, 5)} of {liContacts.length})</span>
                    </div>
                    {liContacts.slice(0, 5).map((c, idx) => (
                      <div key={`${c.fullName}-${idx}`} className="linkedin-preview-row">
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{c.fullName}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {[c.position, c.company].filter(Boolean).join(' · ') || 'LinkedIn connection'}
                          </div>
                        </div>
                        {c.connectedOn && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.connectedOn}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {source === 'facebook' && (
            <>
              <div className="import-guide-box">
                <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: 4 }}>
                  How to export friends from Facebook:
                </strong>
                1. Facebook → <strong>Settings &amp; Privacy</strong> → <strong>Accounts Center</strong> → <strong>Your information and permissions</strong>
                <br />
                2. <strong>Download your information</strong> → select <strong>Friends and followers</strong> → format <strong>JSON</strong>
                <br />
                3. Select the downloaded <code>your_friends.json</code> (or <code>friends.json</code>) below.
              </div>

              <div
                className="linkedin-dropzone"
                onClick={() => fbFileRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fbFileRef.current?.click()
                }}
              >
                <Users size={26} style={{ color: '#60a5fa' }} />
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {fbFileName ? `Loaded: ${fbFileName}` : 'Choose Facebook your_friends.json'}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <span className="btn btn-sm btn-primary">
                    <Upload size={13} />
                    Select JSON
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleFacebookText(SAMPLE_FACEBOOK_JSON, 'sample-your_friends.json')
                    }}
                  >
                    Try sample JSON
                  </button>
                </div>
                <input
                  ref={fbFileRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    const reader = new FileReader()
                    reader.onload = () => handleFacebookText(String(reader.result), f.name)
                    reader.readAsText(f)
                    e.target.value = ''
                  }}
                />
              </div>

              {fbFriends.length > 0 && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#86efac' }}>
                    <CheckCircle2 size={16} />
                    <span>
                      Found <strong>{fbSummary.total}</strong> friends
                      {fbSummary.duplicates > 0 ? ` (${fbSummary.duplicates} already in Catalog-Ya)` : ''}
                    </span>
                  </div>

                  <div className="field">
                    <label htmlFor="fb-group">Assign to Group</label>
                    <input
                      id="fb-group"
                      className="input"
                      value={fbGroup}
                      onChange={(e) => setFbGroup(e.target.value)}
                    />
                  </div>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={fbSkipDups}
                      onChange={(e) => setFbSkipDups(e.target.checked)}
                    />
                    <span>Skip friends already in Catalog-Ya</span>
                  </label>

                  <div className="linkedin-preview">
                    <div className="section-label" style={{ marginBottom: 4 }}>
                      <span>Preview (first {Math.min(fbFriends.length, 5)} of {fbFriends.length})</span>
                    </div>
                    {fbFriends.slice(0, 5).map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="linkedin-preview-row">
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{f.name}</div>
                        {f.connectedDate && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Since {f.connectedDate}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {error && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'var(--danger-soft)',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                color: '#fda4af',
                fontSize: 12.5,
              }}
            >
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {source === 'choose' ? 'Close' : 'Cancel'}
          </button>

          {source === 'linkedin' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={liSummary.toImport === 0}
              style={liSummary.toImport === 0 ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
              onClick={() => {
                const { newPeople, newRelationships, skippedCount } =
                  buildLinkedInImportBatch(liContacts, existingPeople, {
                    groupName: liGroup,
                    skipDuplicates: liSkipDups,
                    autoLinkSameCompany: liAutoLink,
                  })
                const parts = [`Imported ${newPeople.length} from LinkedIn`]
                if (newRelationships.length > 0) parts.push(`linked ${newRelationships.length} coworkers`)
                if (skippedCount > 0) parts.push(`skipped ${skippedCount} duplicates`)
                onImportPeople(newPeople, newRelationships, parts.join(' · '))
              }}
            >
              Import {liSummary.toImport} {liSummary.toImport === 1 ? 'Contact' : 'Contacts'}
            </button>
          )}

          {source === 'facebook' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={fbSummary.toImport === 0}
              style={fbSummary.toImport === 0 ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
              onClick={() => {
                const { newPeople, skippedCount } = buildFacebookImportBatch(
                  fbFriends,
                  existingPeople,
                  { groupName: fbGroup, skipDuplicates: fbSkipDups }
                )
                const parts = [`Imported ${newPeople.length} from Facebook`]
                if (skippedCount > 0) parts.push(`skipped ${skippedCount} duplicates`)
                onImportPeople(newPeople, [], parts.join(' · '))
              }}
            >
              Import {fbSummary.toImport} {fbSummary.toImport === 1 ? 'Friend' : 'Friends'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
