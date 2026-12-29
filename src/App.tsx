import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  Folder,
  FolderPlus,
  Home,
  Network,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { DatabaseState, FolderColorKey, Person, Relationship } from './types'
import {
  buildConnectionsMap,
  categorizeKnowledgeTags,
  exportDatabaseJsonAsync,
  generateId,
  getAllGroups,
  getAllKnowledgeTags,
  getAllOrganizations,
  getInitials,
  loadDatabase,
  loadDatabaseAsync,
  restoreGraphPositionsFromBackup,
  saveDatabaseAsync,
} from './lib/storage'
import { VirtualizedPeopleList } from './components/VirtualizedPeopleList'
import { PersonModal } from './components/PersonModal'
import { PersonDetailDrawer } from './components/PersonDetailDrawer'
import { RelationshipGraph } from './components/RelationshipGraph'
import { ImportHubModal } from './components/ImportHubModal'
import { GroupModal } from './components/GroupModal'
import { HomeFoldersSection } from './components/HomeFoldersSection'

type ActiveView = 'home' | 'directory' | 'graph'
type HomeFocus =
  | 'favorites'
  | 'all'
  | `group:${string}`
  | `supergroup:${string}`

export default function App() {
  const [db, setDb] = useState<DatabaseState>(() => loadDatabase())
  const [hydrated, setHydrated] = useState(false)
  const [view, setView] = useState<ActiveView>('home')
  const [searchQuery, setSearchQuery] = useState('')
  const [homeFocus, setHomeFocus] = useState<HomeFocus>('favorites')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [activeGroupFilter, setActiveGroupFilter] = useState<string | null>(null)
  const [activeOrgFilter, setActiveOrgFilter] = useState<string | null>(null)
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null)
  const [focusedGraphPersonId, setFocusedGraphPersonId] = useState<string | null>(null)
  const [modalPerson, setModalPerson] = useState<Person | null | undefined>(undefined)
  const [importHubOpen, setImportHubOpen] = useState(false)
  const [groupModalInitialIds, setGroupModalInitialIds] = useState<string[] | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const directorySearchRef = useRef<HTMLInputElement>(null)
  const directoryScrollRef = useRef<HTMLDivElement>(null)
  const skipNextSaveRef = useRef(true)

  // Hydrate from IndexedDB on startup (auto-migrating existing localStorage data)
  useEffect(() => {
    let active = true
    loadDatabaseAsync().then((loaded) => {
      if (!active) return
      skipNextSaveRef.current = true
      setDb(loaded)
      setHydrated(true)
    })
    return () => {
      active = false
    }
  }, [])

  // Persist every change asynchronously to IndexedDB (binary photo Blobs)
  useEffect(() => {
    if (!hydrated) return
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }
    saveDatabaseAsync(db).catch(() => {
      setStatusMessage('Warning: Could not save changes to browser storage.')
    })
  }, [db, hydrated])

  const flashStatus = (msg: string) => {
    setStatusMessage(msg)
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev))
    }, 3200)
  }

  const allTags = useMemo(() => getAllKnowledgeTags(db.people), [db.people])
  const categorizedTags = useMemo(() => categorizeKnowledgeTags(allTags), [allTags])
  const allGroups = useMemo(() => getAllGroups(db.people), [db.people])
  const allOrganizations = useMemo(() => getAllOrganizations(db.people), [db.people])

  const favoritesCount = useMemo(
    () => db.people.filter((p) => p.favorite).length,
    [db.people]
  )

  const activeFilterCount =
    (activeTag ? 1 : 0) + (activeGroupFilter ? 1 : 0) + (activeOrgFilter ? 1 : 0)
  const isSearchingOrFiltering =
    searchQuery.trim().length > 0 || activeFilterCount > 0

  const clearAllFilters = () => {
    setActiveTag(null)
    setActiveGroupFilter(null)
    setActiveOrgFilter(null)
  }

  const goHome = () => {
    setView('home')
    setSearchQuery('')
    clearAllFilters()
    setFiltersOpen(false)
  }

  const openFocusInDirectory = (focus: HomeFocus) => {
    setHomeFocus(focus)
    setSearchQuery('')
    clearAllFilters()
    setFiltersOpen(false)
    setView('directory')
  }

  const handleIntroSearchChange = (value: string) => {
    setSearchQuery(value)
  }

  const handleApplyFilterFromAnyView = (
    type: 'group' | 'tag' | 'org',
    value: string | null
  ) => {
    if (type === 'group') setActiveGroupFilter(value)
    if (type === 'tag') setActiveTag(value)
    if (type === 'org') setActiveOrgFilter(value)
  }

  const displayedPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return db.people
      .filter((person) => {
        if (isSearchingOrFiltering) {
          if (
            activeTag &&
            !person.knowledge.some(
              (k) => k.toLowerCase() === activeTag.toLowerCase()
            )
          ) {
            return false
          }
          if (
            activeGroupFilter &&
            !(person.groups ?? []).some(
              (g) => g.toLowerCase() === activeGroupFilter.toLowerCase()
            )
          ) {
            return false
          }
          if (
            activeOrgFilter &&
            (person.organization ?? '').toLowerCase() !==
              activeOrgFilter.toLowerCase()
          ) {
            return false
          }
          if (!q) return true
          const haystack = [
            person.name,
            person.nickname,
            person.role,
            person.organization,
            person.location,
            person.metContext,
            person.notes,
            ...(person.groups ?? []),
            ...person.knowledge,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          return haystack.includes(q)
        }

        if (homeFocus === 'favorites') {
          return Boolean(person.favorite)
        }
        if (homeFocus === 'all') {
          return true
        }
        if (homeFocus.startsWith('group:')) {
          const targetGroup = homeFocus.slice(6).toLowerCase()
          return (person.groups ?? []).some(
            (g) => g.toLowerCase() === targetGroup
          )
        }
        if (homeFocus.startsWith('supergroup:')) {
          const sgId = homeFocus.slice(11)
          const sg = (db.superGroups ?? []).find((s) => s.id === sgId)
          if (!sg) return true
          const memberSet = new Set(sg.groups.map((g) => g.toLowerCase()))
          return (person.groups ?? []).some((g) => memberSet.has(g.toLowerCase()))
        }
        return true
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [
    db.people,
    db.superGroups,
    searchQuery,
    isSearchingOrFiltering,
    activeTag,
    activeGroupFilter,
    activeOrgFilter,
    homeFocus,
  ])

  // Precomputed O(N + E) adjacency map for instant lookups across cards & suggestions
  const connectionsByPersonId = useMemo(
    () => buildConnectionsMap(db.people, db.relationships),
    [db.people, db.relationships]
  )

  const selectedPerson = useMemo(
    () => db.people.find((p) => p.id === selectedPersonId) ?? null,
    [db.people, selectedPersonId]
  )

  const selectedConnections = useMemo(
    () => (selectedPerson ? connectionsByPersonId.get(selectedPerson.id) ?? [] : []),
    [selectedPerson, connectionsByPersonId]
  )

  const handleSavePerson = (person: Person) => {
    setDb((prev) => {
      const exists = prev.people.some((p) => p.id === person.id)
      return {
        ...prev,
        isSampleData: false,
        people: exists
          ? prev.people.map((p) => (p.id === person.id ? person : p))
          : [...prev.people, person],
      }
    })
    setModalPerson(undefined)
    setSelectedPersonId(person.id)
    flashStatus(`Saved ${person.name}`)
  }

  const handleToggleFavorite = (personId: string) => {
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, favorite: !p.favorite } : p
      ),
    }))
  }

  const handleDeletePerson = (personId: string) => {
    const target = db.people.find((p) => p.id === personId)
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      people: prev.people.filter((p) => p.id !== personId),
      relationships: prev.relationships.filter(
        (r) => r.sourceId !== personId && r.targetId !== personId
      ),
    }))
    if (selectedPersonId === personId) setSelectedPersonId(null)
    if (focusedGraphPersonId === personId) setFocusedGraphPersonId(null)
    if (target) flashStatus(`Removed ${target.name}`)
  }

  const handleAddRelationship = (rel: Relationship) => {
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      relationships: [...prev.relationships, rel],
    }))
    flashStatus('Connection linked')
  }

  const handleUpdateRelationship = (rel: Relationship) => {
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      relationships: prev.relationships.map((r) => (r.id === rel.id ? rel : r)),
    }))
  }

  const handleDeleteRelationship = (relId: string) => {
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      relationships: prev.relationships.filter((r) => r.id !== relId),
    }))
    flashStatus('Connection removed')
  }

  const handleClearSampleData = () => {
    setDb({
      version: 1,
      people: [],
      relationships: [],
      isSampleData: false,
    })
    setSelectedPersonId(null)
    setFocusedGraphPersonId(null)
    clearAllFilters()
    setHomeFocus('favorites')
    flashStatus('Sample data cleared — ready for your own people!')
  }

  const handleExport = async () => {
    const defaultName = `catalog-ya-${new Date().toISOString().slice(0, 10)}.json`
    const json = await exportDatabaseJsonAsync(db)

    // 1. Native Tauri desktop Save As dialog
    const tauriInvoke = (
      window as unknown as {
        __TAURI__?: {
          core?: {
            invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>
          }
        }
      }
    ).__TAURI__?.core?.invoke

    if (tauriInvoke) {
      try {
        const savedPath = await tauriInvoke<string | null>('save_export_json', {
          defaultName,
          content: json,
        })
        if (savedPath) {
          const shortName = savedPath.split(/[/\\]/).pop() || savedPath
          flashStatus(`Saved backup to ${shortName}`)
        }
      } catch (err) {
        flashStatus(
          `Export failed: ${err instanceof Error ? err.message : 'Could not save file'}`
        )
      }
      return
    }

    // 2. Browser native Save As dialog (File System Access API: Chrome / Edge / Brave)
    const showSaveFilePicker = (
      window as unknown as {
        showSaveFilePicker?: (options?: {
          suggestedName?: string
          types?: { description?: string; accept: Record<string, string[]> }[]
        }) => Promise<{
          name: string
          createWritable: () => Promise<{
            write: (data: string) => Promise<void>
            close: () => Promise<void>
          }>
        }>
      }
    ).showSaveFilePicker

    if (showSaveFilePicker) {
      try {
        const handle = await showSaveFilePicker({
          suggestedName: defaultName,
          types: [
            {
              description: 'Catalog-Ya JSON Backup',
              accept: { 'application/json': ['.json'] },
            },
          ],
        })
        const writable = await handle.createWritable()
        await writable.write(json)
        await writable.close()
        flashStatus(`Saved backup to ${handle.name}`)
        return
      } catch (err) {
        // User cancelled the Save As dialog — do nothing
        if (err instanceof DOMException && err.name === 'AbortError') {
          return
        }
        // Otherwise fall through to standard download
      }
    }

    // 3. Fallback for browsers without Save As picker
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = defaultName
    a.click()
    URL.revokeObjectURL(url)
    flashStatus('Exported JSON backup')
  }

  const handleBatchImport = (
    newPeople: Person[],
    newRelationships: Relationship[],
    summaryText: string
  ) => {
    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      people: [...prev.people, ...newPeople],
      relationships: [...prev.relationships, ...newRelationships],
    }))
    setImportHubOpen(false)
    flashStatus(summaryText)
  }

  const handleRestoreBackup = (imported: DatabaseState) => {
    setDb(imported)
    restoreGraphPositionsFromBackup(imported.graphPositions)
    setSelectedPersonId(null)
    setFocusedGraphPersonId(null)
    setImportHubOpen(false)
    flashStatus(`Restored ${imported.people.length} people from backup`)
  }

  const handleSaveGroup = (
    groupName: string,
    selectedPersonIds: string[],
    additiveOnly: boolean
  ) => {
    const clean = groupName.trim()
    if (!clean) return
    const lower = clean.toLowerCase()
    const selectedSet = new Set(selectedPersonIds)

    setDb((prev) => ({
      ...prev,
      isSampleData: false,
      people: prev.people.map((p) => {
        const currentGroups = p.groups ?? []
        const hasGroup = currentGroups.some((g) => g.toLowerCase() === lower)
        const shouldHave = selectedSet.has(p.id)

        if (shouldHave && !hasGroup) {
          return { ...p, groups: [...currentGroups, clean] }
        }
        if (!additiveOnly && !shouldHave && hasGroup) {
          return {
            ...p,
            groups: currentGroups.filter((g) => g.toLowerCase() !== lower),
          }
        }
        return p
      }),
    }))

    setGroupModalInitialIds(null)
    flashStatus(
      `Saved group “${clean}” (${selectedPersonIds.length} ${
        selectedPersonIds.length === 1 ? 'person' : 'people'
      })`
    )
  }

  const handleSetFolderColor = (folderKey: string, color: FolderColorKey) => {
    setDb((prev) => ({
      ...prev,
      folderColors: {
        ...(prev.folderColors ?? {}),
        [folderKey]: color,
      },
    }))
  }

  const handleMergeGroupsToSuperGroup = (
    sourceGroup: string,
    targetGroup: string
  ): string => {
    const newId = generateId('sg')
    const sourceLower = sourceGroup.toLowerCase()
    const targetLower = targetGroup.toLowerCase()

    setDb((prev) => {
      // Remove sourceGroup or targetGroup from any existing superGroups first
      const cleanedSupers = (prev.superGroups ?? [])
        .map((sg) => ({
          ...sg,
          groups: sg.groups.filter(
            (g) =>
              g.toLowerCase() !== sourceLower && g.toLowerCase() !== targetLower
          ),
        }))
        .filter((sg) => sg.groups.length > 0)

      return {
        ...prev,
        superGroups: [
          ...cleanedSupers,
          {
            id: newId,
            name: `${targetGroup} & ${sourceGroup}`,
            color: 'darkblue',
            groups: [targetGroup, sourceGroup],
          },
        ],
      }
    })
    flashStatus(`Created Super Group with “${targetGroup}” & “${sourceGroup}”`)
    return newId
  }

  const handleMoveGroupToSuperGroup = (
    groupName: string,
    targetSuperId: string
  ) => {
    const lower = groupName.toLowerCase()
    setDb((prev) => {
      const updated = (prev.superGroups ?? [])
        .map((sg) => {
          if (sg.id === targetSuperId) {
            const exists = sg.groups.some((g) => g.toLowerCase() === lower)
            return exists ? sg : { ...sg, groups: [...sg.groups, groupName] }
          }
          return {
            ...sg,
            groups: sg.groups.filter((g) => g.toLowerCase() !== lower),
          }
        })
        .filter((sg) => sg.groups.length > 0)
      return { ...prev, superGroups: updated }
    })
    flashStatus(`Moved “${groupName}” into Super Group`)
  }

  const handleRemoveGroupFromSuperGroup = (
    groupName: string,
    superGroupId: string
  ) => {
    const lower = groupName.toLowerCase()
    setDb((prev) => {
      const updated = (prev.superGroups ?? [])
        .map((sg) =>
          sg.id === superGroupId
            ? {
                ...sg,
                groups: sg.groups.filter((g) => g.toLowerCase() !== lower),
              }
            : sg
        )
        .filter((sg) => sg.groups.length > 0)
      return { ...prev, superGroups: updated }
    })
    flashStatus(`Moved “${groupName}” back to Home`)
  }

  const handleRenameSuperGroup = (superGroupId: string, newName: string) => {
    setDb((prev) => ({
      ...prev,
      superGroups: (prev.superGroups ?? []).map((sg) =>
        sg.id === superGroupId ? { ...sg, name: newName } : sg
      ),
    }))
  }

  const handleSetSuperGroupColor = (
    superGroupId: string,
    color: FolderColorKey
  ) => {
    setDb((prev) => ({
      ...prev,
      superGroups: (prev.superGroups ?? []).map((sg) =>
        sg.id === superGroupId ? { ...sg, color } : sg
      ),
    }))
  }

  const handleDissolveSuperGroup = (superGroupId: string) => {
    setDb((prev) => ({
      ...prev,
      superGroups: (prev.superGroups ?? []).filter(
        (sg) => sg.id !== superGroupId
      ),
    }))
    if (homeFocus === `supergroup:${superGroupId}`) {
      setHomeFocus('favorites')
    }
    flashStatus('Super Group ungrouped back to Home')
  }

  const renderFilterCard = () => (
    <section className="filter-card" aria-label="Categorized filters">
      <div className="filter-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <SlidersHorizontal size={15} style={{ color: 'var(--accent-hover)' }} />
          <strong style={{ fontSize: 13.5 }}>Filter Directory</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            By group, expertise, or organization
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={clearAllFilters}
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => setFiltersOpen(false)}
            aria-label="Close filters"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="filter-card-sections">
        {allGroups.length > 0 && (
          <div className="filter-category-block">
            <div className="filter-category-title">
              <Folder size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
              Groups
            </div>
            <div className="filter-chip-group">
              {allGroups.map(({ group, count }) => {
                const active =
                  activeGroupFilter?.toLowerCase() === group.toLowerCase()
                return (
                  <button
                    key={group}
                    type="button"
                    className={`tag-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      handleApplyFilterFromAnyView('group', active ? null : group)
                    }
                  >
                    {group}
                    <span className="tag-count">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {categorizedTags.map(({ category, items }) => (
          <div key={category} className="filter-category-block">
            <div className="filter-category-title">
              <Sparkles size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
              {category}
            </div>
            <div className="filter-chip-group">
              {items.map(({ tag, count }) => {
                const active = activeTag?.toLowerCase() === tag.toLowerCase()
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`tag-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      handleApplyFilterFromAnyView('tag', active ? null : tag)
                    }
                  >
                    {tag}
                    <span className="tag-count">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}

        {allOrganizations.length > 0 && (
          <div className="filter-category-block">
            <div className="filter-category-title">
              <Building2 size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
              Organizations
            </div>
            <div className="filter-chip-group">
              {allOrganizations.map(({ org, count }) => {
                const active = activeOrgFilter?.toLowerCase() === org.toLowerCase()
                return (
                  <button
                    key={org}
                    type="button"
                    className={`tag-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      handleApplyFilterFromAnyView('org', active ? null : org)
                    }
                  >
                    {org}
                    <span className="tag-count">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <button
          type="button"
          className="brand-btn"
          onClick={goHome}
          title="Back to Catalog-Ya Home"
        >
          <img src="/logo.png" alt="Catalog-Ya logo" className="brand-logo-img" />
          <div>
            <div className="brand-title">Catalog-Ya</div>
            <div className="brand-sub">Names, faces & connections</div>
          </div>
        </button>

        <nav className="view-tabs" aria-label="View mode">
          <button
            type="button"
            className={`view-tab ${view === 'home' ? 'active' : ''}`}
            onClick={goHome}
          >
            <Home size={15} />
            Home
          </button>
          <button
            type="button"
            className={`view-tab ${view === 'directory' ? 'active' : ''}`}
            onClick={() => setView('directory')}
          >
            <Users size={15} />
            People ({db.people.length})
          </button>
          <button
            type="button"
            className={`view-tab ${view === 'graph' ? 'active' : ''}`}
            onClick={() => setView('graph')}
          >
            <Network size={15} />
            Graph ({db.relationships.length})
          </button>
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleExport}
            title="Export JSON backup"
          >
            <Download size={14} />
            Export
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setImportHubOpen(true)}
            title="Import from LinkedIn, Facebook, or JSON backup"
          >
            <Upload size={14} />
            Import
          </button>
        </div>
      </header>

      {/* Sample Data Banner (hidden on calm home screen unless cleared via footer) */}
      {db.isSampleData && view !== 'home' && (
        <div className="sample-banner">
          <span>
            Showing sample profiles & connections so you can explore right away. Everything saves locally in your browser.
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleClearSampleData}
          >
            <Trash2 size={13} />
            Clear sample data
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="main-content">
        {view === 'home' ? (
          <div className="intro-dashboard">
            <div className="intro-center">
              {/* Centered Google-style Logo Lockup */}
              <div className="intro-logo-lockup">
                <img
                  src="/logo.png"
                  alt="Catalog-Ya logo"
                  className="intro-logo-img"
                />
                <h1 className="intro-wordmark">Catalog-Ya</h1>
                <p className="intro-tagline">
                  Remember names, faces, what people know, and who they’re connected to.
                </p>
              </div>

              {/* Centered Pill Search Bar + Filters Toggle + Live Suggestion Cards */}
              <div className="intro-search-wrap">
                <div className="intro-search-pill">
                  <Search size={19} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    placeholder="Search a name, skill, company, or note..."
                    value={searchQuery}
                    onChange={(e) => handleIntroSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && isSearchingOrFiltering) {
                        e.preventDefault()
                        setView('directory')
                      } else if (e.key === 'Escape') {
                        setSearchQuery('')
                        clearAllFilters()
                      }
                    }}
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ padding: 6 }}
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <X size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-sm intro-pill-btn ${
                      filtersOpen || activeFilterCount > 0 ? 'active' : ''
                    }`}
                    onClick={() => setFiltersOpen((open) => !open)}
                    aria-expanded={filtersOpen}
                  >
                    <SlidersHorizontal size={14} />
                    Filters
                    {activeFilterCount > 0 && (
                      <span className="filter-count-badge">{activeFilterCount}</span>
                    )}
                    {filtersOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </div>

                {filtersOpen && renderFilterCard()}

                {/* Live Search Suggestion Cards right on Home */}
                {isSearchingOrFiltering && (
                  <div className="home-suggestions-panel">
                    <div className="home-suggestions-header">
                      <span>
                        {displayedPeople.length === 0
                          ? 'No matching people'
                          : `${displayedPeople.length} ${
                              displayedPeople.length === 1 ? 'match' : 'matches'
                            }`}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {displayedPeople.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => setView('directory')}
                          >
                            View all in People
                            <ArrowRight size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            setSearchQuery('')
                            clearAllFilters()
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {displayedPeople.length === 0 ? (
                      <div className="home-suggestions-empty">
                        No one matches your search yet. Try another name, skill, or company — or{' '}
                        <button
                          type="button"
                          className="inline-link-btn"
                          onClick={() => setModalPerson(null)}
                        >
                          add a new person
                        </button>
                        .
                      </div>
                    ) : (
                      <div className="home-suggestions-list">
                        {displayedPeople.slice(0, 5).map((person) => {
                          const connCount =
                            connectionsByPersonId.get(person.id)?.length ?? 0
                          const subtitle = [person.role, person.organization]
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <button
                              key={person.id}
                              type="button"
                              className="suggestion-card"
                              onClick={() => setSelectedPersonId(person.id)}
                            >
                              <div
                                className="suggestion-portrait"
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
                              <div className="suggestion-body">
                                <div className="suggestion-top">
                                  <span className="suggestion-name">{person.name}</span>
                                  {person.favorite && (
                                    <Star
                                      size={13}
                                      fill="#f59e0b"
                                      style={{ color: '#f59e0b', flexShrink: 0 }}
                                    />
                                  )}
                                  <span className="suggestion-conn-count">
                                    {connCount} {connCount === 1 ? 'link' : 'links'}
                                  </span>
                                </div>
                                {subtitle && (
                                  <div className="suggestion-sub">{subtitle}</div>
                                )}
                                {person.knowledge.length > 0 && (
                                  <div className="suggestion-tags">
                                    {person.knowledge.slice(0, 3).map((tag) => (
                                      <span key={tag} className="knowledge-pill">
                                        {tag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Prominent Home Primary CTAs */}
              {!isSearchingOrFiltering && (
                <div className="intro-primary-cta">
                  <button
                    type="button"
                    className="btn btn-add-green intro-add-btn"
                    onClick={() => setModalPerson(null)}
                  >
                    <Plus size={18} />
                    Add Person
                  </button>
                  <button
                    type="button"
                    className="btn intro-group-btn"
                    onClick={() => setGroupModalInitialIds([])}
                  >
                    <FolderPlus size={17} />
                    Add Group
                  </button>
                </div>
              )}

              {/* Style #2 Folders with Color Editing & Drag-and-Drop Super Groups */}
              <HomeFoldersSection
                people={db.people}
                allGroups={allGroups}
                favoritesCount={favoritesCount}
                relationshipsCount={db.relationships.length}
                folderColors={db.folderColors ?? {}}
                superGroups={db.superGroups ?? []}
                onOpenFavorites={() => openFocusInDirectory('favorites')}
                onOpenGroup={(group) => openFocusInDirectory(`group:${group}`)}
                onOpenSuperGroupPeople={(sgId) =>
                  openFocusInDirectory(`supergroup:${sgId}`)
                }
                onOpenAllPeople={() => openFocusInDirectory('all')}
                onOpenGraph={() => setView('graph')}
                onSetFolderColor={handleSetFolderColor}
                onMergeGroupsToSuperGroup={handleMergeGroupsToSuperGroup}
                onMoveGroupToSuperGroup={handleMoveGroupToSuperGroup}
                onRemoveGroupFromSuperGroup={handleRemoveGroupFromSuperGroup}
                onRenameSuperGroup={handleRenameSuperGroup}
                onSetSuperGroupColor={handleSetSuperGroupColor}
                onDissolveSuperGroup={handleDissolveSuperGroup}
              />

              {/* Quiet Footer */}
              <div className="intro-footer-stats">
                <span>
                  {db.people.length} {db.people.length === 1 ? 'person' : 'people'} ·{' '}
                  {db.relationships.length}{' '}
                  {db.relationships.length === 1 ? 'connection' : 'connections'} saved locally
                </span>
                {db.isSampleData && (
                  <>
                    <span style={{ opacity: 0.4 }}>·</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ padding: '2px 8px', fontSize: 12 }}
                      onClick={handleClearSampleData}
                    >
                      Clear sample data
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : view === 'directory' ? (
          <div ref={directoryScrollRef} className="directory-container">
            <div className="home-shell">
              {/* 1. Clean Search Bar + Toggleable Filter Card Button */}
              <div className="home-search-bar">
                <div className="search-box">
                  <Search size={17} />
                  <input
                    ref={directorySearchRef}
                    className="search-input"
                    placeholder="Search anyone by name, what they know, company, or notes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className={`btn filter-toggle-btn ${
                    filtersOpen || activeFilterCount > 0 ? 'active' : ''
                  }`}
                  onClick={() => setFiltersOpen((open) => !open)}
                  aria-expanded={filtersOpen}
                >
                  <SlidersHorizontal size={15} />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="filter-count-badge">{activeFilterCount}</span>
                  )}
                  {filtersOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>

              {/* 2. Collapsible Categorized Filter Card */}
              {filtersOpen && renderFilterCard()}

              {/* 3. Favorites / Specific Group Selector (or Active Search/Filter Summary) */}
              {isSearchingOrFiltering ? (
                <div className="focus-bar">
                  <div className="stats-strip">
                    <span>
                      Found <strong>{displayedPeople.length}</strong>{' '}
                      {displayedPeople.length === 1 ? 'person' : 'people'}
                    </span>
                    {activeGroupFilter && (
                      <button
                        type="button"
                        className="tag-chip active"
                        onClick={() => setActiveGroupFilter(null)}
                      >
                        Group: {activeGroupFilter}
                        <X size={12} />
                      </button>
                    )}
                    {activeTag && (
                      <button
                        type="button"
                        className="tag-chip active"
                        onClick={() => setActiveTag(null)}
                      >
                        Knows: {activeTag}
                        <X size={12} />
                      </button>
                    )}
                    {activeOrgFilter && (
                      <button
                        type="button"
                        className="tag-chip active"
                        onClick={() => setActiveOrgFilter(null)}
                      >
                        Org: {activeOrgFilter}
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setSearchQuery('')
                      clearAllFilters()
                    }}
                  >
                    Back to{' '}
                    {homeFocus === 'favorites'
                      ? 'Favorites'
                      : homeFocus === 'all'
                        ? 'All People'
                        : homeFocus.startsWith('supergroup:')
                          ? (db.superGroups ?? []).find(
                              (s) => s.id === homeFocus.slice(11)
                            )?.name ?? 'Super Group'
                          : homeFocus.slice(6)}
                  </button>
                </div>
              ) : (
                <div className="focus-bar">
                  <div className="focus-pills">
                    <button
                      type="button"
                      className={`focus-pill ${
                        homeFocus === 'favorites' ? 'favorite-active' : ''
                      }`}
                      onClick={() => setHomeFocus('favorites')}
                    >
                      <Star
                        size={14}
                        fill={homeFocus === 'favorites' ? 'currentColor' : 'none'}
                      />
                      Favorites
                      <span className="tag-count">{favoritesCount}</span>
                    </button>

                    {(db.superGroups ?? []).map((sg) => {
                      const key: HomeFocus = `supergroup:${sg.id}`
                      const memberSet = new Set(
                        sg.groups.map((g) => g.toLowerCase())
                      )
                      const count = db.people.filter((p) =>
                        (p.groups ?? []).some((g) =>
                          memberSet.has(g.toLowerCase())
                        )
                      ).length
                      return (
                        <button
                          key={sg.id}
                          type="button"
                          className={`focus-pill ${homeFocus === key ? 'active' : ''}`}
                          onClick={() => setHomeFocus(key)}
                        >
                          <Folder size={13} />
                          {sg.name}
                          <span className="tag-count">{count}</span>
                        </button>
                      )
                    })}

                    {allGroups.map(({ group, count }) => {
                      const key: HomeFocus = `group:${group}`
                      return (
                        <button
                          key={group}
                          type="button"
                          className={`focus-pill ${homeFocus === key ? 'active' : ''}`}
                          onClick={() => setHomeFocus(key)}
                        >
                          {group}
                          <span className="tag-count">{count}</span>
                        </button>
                      )
                    })}

                    <button
                      type="button"
                      className={`focus-pill ${homeFocus === 'all' ? 'active' : ''}`}
                      onClick={() => setHomeFocus('all')}
                    >
                      All People
                      <span className="tag-count">{db.people.length}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-add-green btn-sm"
                    onClick={() => setModalPerson(null)}
                  >
                    <Plus size={14} />
                    Add Person
                  </button>
                </div>
              )}

              {/* 4. People Feed (1 per row) */}
              {displayedPeople.length === 0 ? (
                <div className="empty-state">
                  {homeFocus === 'favorites' &&
                  !isSearchingOrFiltering &&
                  db.people.length > 0 ? (
                    <>
                      <Star size={34} style={{ opacity: 0.4, color: '#f59e0b' }} />
                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                        }}
                      >
                        No favorites pinned yet
                      </div>
                      <div style={{ fontSize: 13, maxWidth: 360 }}>
                        Star the people you want quick access to, or switch to a group above.
                      </div>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setHomeFocus('all')}
                      >
                        Browse All People ({db.people.length})
                      </button>
                    </>
                  ) : (
                    <>
                      <Users size={36} style={{ opacity: 0.4 }} />
                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {db.people.length === 0
                          ? 'Your Catalog-Ya is empty'
                          : 'No matching people found'}
                      </div>
                      <div style={{ fontSize: 13, maxWidth: 360 }}>
                        {db.people.length === 0
                          ? 'Create your first profile with a face photo, what they know, and who they are connected to.'
                          : 'Try adjusting your search or clearing filters.'}
                      </div>
                      {db.people.length === 0 && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setModalPerson(null)}
                        >
                          <Plus size={15} />
                          Add First Person
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <VirtualizedPeopleList
                  people={displayedPeople}
                  connectionsByPersonId={connectionsByPersonId}
                  selectedPersonId={selectedPersonId}
                  scrollContainerRef={directoryScrollRef}
                  onSelectPerson={(id) => setSelectedPersonId(id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              )}
            </div>
          </div>
        ) : (
          <RelationshipGraph
            people={db.people}
            relationships={db.relationships}
            selectedPersonId={selectedPersonId}
            focusedPersonId={focusedGraphPersonId}
            activeTag={activeTag}
            allTags={allTags}
            legacySavedPositions={db.graphPositions}
            onLayoutResetToast={() => flashStatus('Graph layout reset')}
            onSelectPerson={(id) => setSelectedPersonId(id)}
            onClearFocus={() => setFocusedGraphPersonId(null)}
            onSelectTag={(tag) => setActiveTag(tag)}
            onAddSelectedToGroup={(ids) => setGroupModalInitialIds(ids)}
          />
        )}
      </main>

      {/* Profile Detail Drawer */}
      {selectedPerson && (
        <PersonDetailDrawer
          person={selectedPerson}
          allPeople={db.people}
          connections={selectedConnections}
          onClose={() => setSelectedPersonId(null)}
          onEdit={(p) => setModalPerson(p)}
          onToggleFavorite={handleToggleFavorite}
          onDelete={handleDeletePerson}
          onSelectPerson={(id) => setSelectedPersonId(id)}
          onAddRelationship={handleAddRelationship}
          onUpdateRelationship={handleUpdateRelationship}
          onDeleteRelationship={handleDeleteRelationship}
          onFocusInGraph={(id) => {
            setSelectedPersonId(null)
            setFocusedGraphPersonId(id)
            setView('graph')
          }}
          onFilterByTag={(tag) => {
            setActiveTag(tag)
            setSelectedPersonId(null)
            setView('directory')
          }}
        />
      )}

      {/* Create / Edit Person Modal */}
      {modalPerson !== undefined && (
        <PersonModal
          initial={modalPerson}
          suggestedTags={allTags.map((t) => t.tag)}
          suggestedGroups={allGroups.map((g) => g.group)}
          onSave={handleSavePerson}
          onClose={() => setModalPerson(undefined)}
        />
      )}

      {/* Multi-Source Import Hub Modal */}
      {importHubOpen && (
        <ImportHubModal
          existingPeople={db.people}
          onImportPeople={handleBatchImport}
          onRestoreBackup={handleRestoreBackup}
          onClose={() => setImportHubOpen(false)}
        />
      )}

      {/* Add / Edit Group Modal */}
      {groupModalInitialIds !== null && (
        <GroupModal
          people={db.people}
          existingGroups={allGroups.map((g) => g.group)}
          initialSelectedIds={groupModalInitialIds}
          onSave={handleSaveGroup}
          onClose={() => setGroupModalInitialIds(null)}
        />
      )}

      {/* Toast Notification */}
      {statusMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            background: '#1e293b',
            border: '1px solid rgba(99, 102, 241, 0.5)',
            color: '#f8fafc',
            padding: '9px 14px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 500,
            boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
            zIndex: 60,
          }}
        >
          {statusMessage}
        </div>
      )}
    </div>
  )
}
