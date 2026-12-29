import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Folder,
  FolderOutput,
  Network,
  Palette,
  Pencil,
  Star,
  Ungroup,
  Users,
  X,
} from 'lucide-react'
import {
  FOLDER_COLORS,
  FolderColorKey,
  Person,
  SuperGroup,
} from '../types'
import { AeroFolderCard, GROUP_AERO_THEMES } from './AeroFolderCard'

interface GroupSummary {
  group: string
  count: number
}

interface HomeFoldersSectionProps {
  people: Person[]
  allGroups: GroupSummary[]
  favoritesCount: number
  relationshipsCount: number
  folderColors: Record<string, FolderColorKey>
  superGroups: SuperGroup[]
  onOpenFavorites: () => void
  onOpenGroup: (groupName: string) => void
  onOpenSuperGroupPeople: (superGroupId: string) => void
  onOpenAllPeople: () => void
  onOpenGraph: () => void
  onSetFolderColor: (folderKey: string, color: FolderColorKey) => void
  onMergeGroupsToSuperGroup: (sourceGroup: string, targetGroup: string) => string
  onMoveGroupToSuperGroup: (groupName: string, superGroupId: string) => void
  onRemoveGroupFromSuperGroup: (groupName: string, superGroupId: string) => void
  onRenameSuperGroup: (superGroupId: string, newName: string) => void
  onSetSuperGroupColor: (superGroupId: string, color: FolderColorKey) => void
  onDissolveSuperGroup: (superGroupId: string) => void
}

interface ColorMenuState {
  kind: 'folder' | 'supergroup'
  id: string // folderKey or superGroupId
  label: string
  currentColor: FolderColorKey
  parentSuperGroupId?: string
  groupName?: string
}

export const HomeFoldersSection: React.FC<HomeFoldersSectionProps> = ({
  people,
  allGroups,
  favoritesCount,
  relationshipsCount,
  folderColors,
  superGroups,
  onOpenFavorites,
  onOpenGroup,
  onOpenSuperGroupPeople,
  onOpenAllPeople,
  onOpenGraph,
  onSetFolderColor,
  onMergeGroupsToSuperGroup,
  onMoveGroupToSuperGroup,
  onRemoveGroupFromSuperGroup,
  onRenameSuperGroup,
  onSetSuperGroupColor,
  onDissolveSuperGroup,
}) => {
  const [openSuperGroupId, setOpenSuperGroupId] = useState<string | null>(null)
  const [editingSuperGroupName, setEditingSuperGroupName] = useState(false)
  const [superGroupNameDraft, setSuperGroupNameDraft] = useState('')
  const [colorMenu, setColorMenu] = useState<ColorMenuState | null>(null)

  // Drag-and-drop state
  const [draggingGroup, setDraggingGroup] = useState<string | null>(null)
  const [draggingFromSuperId, setDraggingFromSuperId] = useState<string | null>(null)
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null)
  const [droppingToHomeRoot, setDroppingToHomeRoot] = useState(false)

  const popoverRef = useRef<HTMLDivElement>(null)

  // Close color popover on outside click or Escape
  useEffect(() => {
    if (!colorMenu) return
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setColorMenu(null)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColorMenu(null)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [colorMenu])

  // Map group name (lowercase) -> summary
  const groupSummaryMap = useMemo(() => {
    const map = new Map<string, GroupSummary>()
    allGroups.forEach((g) => map.set(g.group.toLowerCase(), g))
    return map
  }, [allGroups])

  // Stable default color per group
  const getGroupColor = (groupName: string, fallbackIndex = 0): FolderColorKey => {
    const key = `group:${groupName.toLowerCase()}`
    if (folderColors[key]) return folderColors[key]
    let hash = 0
    for (let i = 0; i < groupName.length; i++) {
      hash = groupName.charCodeAt(i) + ((hash << 5) - hash)
    }
    const idx =
      groupName.length > 0
        ? Math.abs(hash) % GROUP_AERO_THEMES.length
        : fallbackIndex % GROUP_AERO_THEMES.length
    return GROUP_AERO_THEMES[idx]
  }

  // Track which groups are currently nested inside a Super Group
  const nestedGroupSet = useMemo(() => {
    const set = new Set<string>()
    superGroups.forEach((sg) => {
      sg.groups.forEach((g) => set.add(g.toLowerCase()))
    })
    return set
  }, [superGroups])

  const topLevelGroups = useMemo(
    () => allGroups.filter((g) => !nestedGroupSet.has(g.group.toLowerCase())),
    [allGroups, nestedGroupSet]
  )

  const activeSuperGroup = useMemo(
    () => superGroups.find((sg) => sg.id === openSuperGroupId) ?? null,
    [superGroups, openSuperGroupId]
  )

  // Compute unique people count inside a super group
  const getSuperGroupPeopleCount = (sg: SuperGroup): number => {
    const groupSet = new Set(sg.groups.map((g) => g.toLowerCase()))
    let count = 0
    for (const p of people) {
      if ((p.groups ?? []).some((g) => groupSet.has(g.toLowerCase()))) {
        count++
      }
    }
    return count
  }

  const handleGroupDragStart = (
    e: React.DragEvent,
    groupName: string,
    fromSuperId: string | null
  ) => {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', groupName)
    setDraggingGroup(groupName)
    setDraggingFromSuperId(fromSuperId)
    setColorMenu(null)
  }

  const handleDragEnd = () => {
    setDraggingGroup(null)
    setDraggingFromSuperId(null)
    setDropTargetKey(null)
    setDroppingToHomeRoot(false)
  }

  const handleDropOnGroup = (e: React.DragEvent, targetGroup: string) => {
    e.preventDefault()
    e.stopPropagation()
    const source = draggingGroup || e.dataTransfer.getData('text/plain')
    handleDragEnd()
    if (!source || source.toLowerCase() === targetGroup.toLowerCase()) return

    const newSuperId = onMergeGroupsToSuperGroup(source, targetGroup)
    setOpenSuperGroupId(newSuperId)
    setEditingSuperGroupName(true)
    setSuperGroupNameDraft(`${targetGroup} & ${source}`)
  }

  const handleDropOnSuperGroup = (e: React.DragEvent, targetSuperId: string) => {
    e.preventDefault()
    e.stopPropagation()
    const source = draggingGroup || e.dataTransfer.getData('text/plain')
    handleDragEnd()
    if (!source) return
    onMoveGroupToSuperGroup(source, targetSuperId)
    setOpenSuperGroupId(targetSuperId)
  }

  const handleDropOnHomeGrid = (e: React.DragEvent) => {
    e.preventDefault()
    if (!draggingGroup || !draggingFromSuperId) {
      handleDragEnd()
      return
    }
    const group = draggingGroup
    const superId = draggingFromSuperId
    handleDragEnd()
    onRemoveGroupFromSuperGroup(group, superId)
  }

  const favColor: FolderColorKey = folderColors['favorites'] ?? 'orange'
  const allColor: FolderColorKey = folderColors['all'] ?? 'generic'
  const graphColor: FolderColorKey = folderColors['graph'] ?? 'violet'

  const commitSuperGroupRename = () => {
    if (activeSuperGroup && superGroupNameDraft.trim()) {
      onRenameSuperGroup(activeSuperGroup.id, superGroupNameDraft.trim())
    }
    setEditingSuperGroupName(false)
  }

  return (
    <div className="intro-shortcuts-section">
      {/* Main Home Folder Grid (also acts as drop zone when dragging a group OUT of a Super Group) */}
      <div
        className={`intro-shortcuts-grid ${droppingToHomeRoot ? 'home-drop-active' : ''}`}
        onDragOver={(e) => {
          if (draggingGroup && draggingFromSuperId) {
            e.preventDefault()
            setDroppingToHomeRoot(true)
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDroppingToHomeRoot(false)
          }
        }}
        onDrop={handleDropOnHomeGrid}
      >
        {/* Favorites */}
        <AeroFolderCard
          label="Favorites"
          countText={`${favoritesCount} ${favoritesCount === 1 ? 'person' : 'people'}`}
          theme={favColor}
          icon={<Star size={24} fill="currentColor" strokeWidth={1.6} />}
          onClick={onOpenFavorites}
          onEditColor={() =>
            setColorMenu({
              kind: 'folder',
              id: 'favorites',
              label: 'Favorites',
              currentColor: favColor,
            })
          }
        />

        {/* Super Groups */}
        {superGroups.map((sg) => {
          const sgColor: FolderColorKey = sg.color ?? 'darkblue'
          const subColors = sg.groups.map((g, idx) => getGroupColor(g, idx))
          const uniquePeople = getSuperGroupPeopleCount(sg)
          const targetKey = `super:${sg.id}`
          const isOpen = openSuperGroupId === sg.id
          return (
            <AeroFolderCard
              key={sg.id}
              label={sg.name}
              countText={`${sg.groups.length} ${sg.groups.length === 1 ? 'group' : 'groups'} · ${uniquePeople}`}
              theme={sgColor}
              subFolderColors={subColors}
              isActive={isOpen}
              isDropTarget={dropTargetKey === targetKey}
              onClick={() => {
                setOpenSuperGroupId((prev) => (prev === sg.id ? null : sg.id))
                setEditingSuperGroupName(false)
              }}
              onEditColor={() =>
                setColorMenu({
                  kind: 'supergroup',
                  id: sg.id,
                  label: sg.name,
                  currentColor: sgColor,
                })
              }
              onDragOver={(e) => {
                if (!draggingGroup) return
                e.preventDefault()
                e.stopPropagation()
                setDropTargetKey(targetKey)
                setDroppingToHomeRoot(false)
              }}
              onDragLeave={() => {
                if (dropTargetKey === targetKey) setDropTargetKey(null)
              }}
              onDrop={(e) => handleDropOnSuperGroup(e, sg.id)}
            />
          )
        })}

        {/* Top-Level Group Folders (Draggable!) */}
        {topLevelGroups.map(({ group, count }, idx) => {
          const color = getGroupColor(group, idx)
          const folderKey = `group:${group.toLowerCase()}`
          const canBeTarget =
            Boolean(draggingGroup) &&
            draggingGroup!.toLowerCase() !== group.toLowerCase()
          return (
            <AeroFolderCard
              key={group}
              label={group}
              countText={`${count} ${count === 1 ? 'person' : 'people'}`}
              theme={color}
              icon={<Folder size={23} strokeWidth={1.9} />}
              draggable
              isDragging={draggingGroup?.toLowerCase() === group.toLowerCase()}
              isDropTarget={dropTargetKey === folderKey}
              onClick={() => onOpenGroup(group)}
              onEditColor={() =>
                setColorMenu({
                  kind: 'folder',
                  id: folderKey,
                  label: group,
                  currentColor: color,
                  groupName: group,
                })
              }
              onDragStart={(e) => handleGroupDragStart(e, group, null)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => {
                if (!canBeTarget) return
                e.preventDefault()
                e.stopPropagation()
                setDropTargetKey(folderKey)
                setDroppingToHomeRoot(false)
              }}
              onDragLeave={() => {
                if (dropTargetKey === folderKey) setDropTargetKey(null)
              }}
              onDrop={(e) => handleDropOnGroup(e, group)}
            />
          )
        })}

        {/* All People */}
        <AeroFolderCard
          label="All People"
          countText={`${people.length} total`}
          theme={allColor}
          icon={<Users size={23} strokeWidth={1.9} />}
          onClick={onOpenAllPeople}
          onEditColor={() =>
            setColorMenu({
              kind: 'folder',
              id: 'all',
              label: 'All People',
              currentColor: allColor,
            })
          }
        />

        {/* Graph */}
        <AeroFolderCard
          label="Graph"
          countText={`${relationshipsCount} ${relationshipsCount === 1 ? 'link' : 'links'}`}
          theme={graphColor}
          icon={<Network size={23} strokeWidth={1.9} />}
          onClick={onOpenGraph}
          onEditColor={() =>
            setColorMenu({
              kind: 'folder',
              id: 'graph',
              label: 'Graph',
              currentColor: graphColor,
            })
          }
        />
      </div>

      {/* Subtle hint when user has 2+ groups or is dragging */}
      {(allGroups.length >= 2 || draggingGroup) && (
        <div className="folder-drag-hint">
          {draggingGroup
            ? draggingFromSuperId
              ? `Drop “${draggingGroup}” onto the Home row to move it out, or onto another folder`
              : `Drop “${draggingGroup}” onto another group folder to create a Super Group`
            : 'Tip: Hover a folder (or right-click) to change its color · Drag one group onto another to make a Super Group'}
        </div>
      )}

      {/* Expanded Super Group Tray */}
      {activeSuperGroup && (
        <div className="super-group-tray">
          <div className="super-group-tray-header">
            <div className="super-group-tray-title-wrap">
              {editingSuperGroupName ? (
                <form
                  className="super-group-rename-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    commitSuperGroupRename()
                  }}
                >
                  <input
                    className="super-group-rename-input"
                    value={superGroupNameDraft}
                    onChange={(e) => setSuperGroupNameDraft(e.target.value)}
                    onBlur={commitSuperGroupRename}
                    autoFocus
                    placeholder="Super Group name..."
                  />
                  <button type="submit" className="btn btn-sm btn-add-green">
                    <Check size={13} />
                  </button>
                </form>
              ) : (
                <>
                  <strong className="super-group-tray-title">
                    {activeSuperGroup.name}
                  </strong>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost btn-icon"
                    title="Rename Super Group"
                    onClick={() => {
                      setSuperGroupNameDraft(activeSuperGroup.name)
                      setEditingSuperGroupName(true)
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                </>
              )}
            </div>

            <div className="super-group-tray-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenSuperGroupPeople(activeSuperGroup.id)}
              >
                <ArrowUpRight size={13} />
                View all ({getSuperGroupPeopleCount(activeSuperGroup)})
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setColorMenu({
                    kind: 'supergroup',
                    id: activeSuperGroup.id,
                    label: activeSuperGroup.name,
                    currentColor: activeSuperGroup.color ?? 'darkblue',
                  })
                }
                title="Change Super Group folder color"
              >
                <Palette size={13} />
                Color
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  onDissolveSuperGroup(activeSuperGroup.id)
                  setOpenSuperGroupId(null)
                }}
                title="Ungroup folders back to Home"
              >
                <Ungroup size={13} />
                Ungroup
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost btn-icon"
                onClick={() => setOpenSuperGroupId(null)}
                aria-label="Close Super Group"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="super-group-tray-grid">
            {activeSuperGroup.groups.map((groupName, idx) => {
              const summary = groupSummaryMap.get(groupName.toLowerCase())
              const count = summary?.count ?? 0
              const color = getGroupColor(groupName, idx)
              const folderKey = `group:${groupName.toLowerCase()}`
              return (
                <AeroFolderCard
                  key={groupName}
                  label={groupName}
                  countText={`${count} ${count === 1 ? 'person' : 'people'}`}
                  theme={color}
                  icon={<Folder size={23} strokeWidth={1.9} />}
                  draggable
                  isDragging={
                    draggingGroup?.toLowerCase() === groupName.toLowerCase()
                  }
                  onClick={() => onOpenGroup(groupName)}
                  onEditColor={() =>
                    setColorMenu({
                      kind: 'folder',
                      id: folderKey,
                      label: groupName,
                      currentColor: color,
                      parentSuperGroupId: activeSuperGroup.id,
                      groupName,
                    })
                  }
                  onDragStart={(e) =>
                    handleGroupDragStart(e, groupName, activeSuperGroup.id)
                  }
                  onDragEnd={handleDragEnd}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Folder Color & Options Popover */}
      {colorMenu && (
        <div className="folder-color-popover-backdrop">
          <div ref={popoverRef} className="folder-color-popover">
            <div className="folder-color-popover-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Palette size={14} style={{ color: '#fb923c' }} />
                <span>
                  <strong>{colorMenu.label}</strong> color
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost btn-icon"
                onClick={() => setColorMenu(null)}
                aria-label="Close color picker"
              >
                <X size={14} />
              </button>
            </div>

            <div className="folder-swatch-grid">
              {FOLDER_COLORS.map((c) => {
                const selected = colorMenu.currentColor === c.key
                return (
                  <button
                    key={c.key}
                    type="button"
                    className={`folder-swatch-btn ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      if (colorMenu.kind === 'supergroup') {
                        onSetSuperGroupColor(colorMenu.id, c.key)
                      } else {
                        onSetFolderColor(colorMenu.id, c.key)
                      }
                      setColorMenu((prev) =>
                        prev ? { ...prev, currentColor: c.key } : null
                      )
                    }}
                    title={c.label}
                  >
                    <span
                      className="folder-swatch-dot"
                      style={{ background: c.swatch }}
                    >
                      {selected && (
                        <Check
                          size={12}
                          strokeWidth={3}
                          style={{
                            color: c.key === 'white' || c.key === 'yellow' ? '#1f1217' : '#ffffff',
                          }}
                        />
                      )}
                    </span>
                    <span className="folder-swatch-name">{c.label}</span>
                  </button>
                )
              })}
            </div>

            {colorMenu.parentSuperGroupId && colorMenu.groupName && (
              <div className="folder-color-popover-footer">
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onRemoveGroupFromSuperGroup(
                      colorMenu.groupName!,
                      colorMenu.parentSuperGroupId!
                    )
                    setColorMenu(null)
                  }}
                >
                  <FolderOutput size={13} />
                  Move out of Super Group
                </button>
              </div>
            )}

            {colorMenu.kind === 'supergroup' && (
              <div className="folder-color-popover-footer">
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onDissolveSuperGroup(colorMenu.id)
                    if (openSuperGroupId === colorMenu.id) {
                      setOpenSuperGroupId(null)
                    }
                    setColorMenu(null)
                  }}
                >
                  <Ungroup size={13} />
                  Ungroup folders back to Home
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
