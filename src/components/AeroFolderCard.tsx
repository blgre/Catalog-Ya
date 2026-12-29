import React from 'react'
import { Palette } from 'lucide-react'
import { FolderColorKey } from '../types'

export type AeroFolderTheme = FolderColorKey

export const GROUP_AERO_THEMES: FolderColorKey[] = [
  'pink',
  'aqua',
  'green',
  'blue',
  'syft',
  'red',
  'yellow',
]

interface AeroFolderCardProps {
  label: string
  countText: string
  theme: FolderColorKey
  icon?: React.ReactNode
  subFolderColors?: FolderColorKey[]
  isActive?: boolean
  draggable?: boolean
  isDropTarget?: boolean
  isDragging?: boolean
  onClick: () => void
  onEditColor?: (e: React.MouseEvent) => void
  onDragStart?: (e: React.DragEvent) => void
  onDragEnd?: () => void
  onDragOver?: (e: React.DragEvent) => void
  onDragLeave?: () => void
  onDrop?: (e: React.DragEvent) => void
}

export const AeroFolderCard: React.FC<AeroFolderCardProps> = ({
  label,
  countText,
  theme,
  icon,
  subFolderColors,
  isActive,
  draggable,
  isDropTarget,
  isDragging,
  onClick,
  onEditColor,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  return (
    <div
      className={`aero-folder-wrap ${isDropTarget ? 'drop-target' : ''} ${
        isDragging ? 'dragging' : ''
      } ${isActive ? 'active' : ''}`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onContextMenu={(e) => {
        if (onEditColor) {
          e.preventDefault()
          onEditColor(e)
        }
      }}
    >
      <button
        type="button"
        className={`aero-folder-card aero-theme-${theme}`}
        onClick={onClick}
        title={
          draggable
            ? `${label} — ${countText} (drag onto another group to make a Super Group, or right-click to change color)`
            : `${label} — ${countText} (right-click to change color)`
        }
      >
        <span className="aero-folder-visual" aria-hidden="true">
          <span className="aero-folder-tab" />
          <span className="aero-folder-body">
            {subFolderColors && subFolderColors.length > 0 ? (
              <span className="super-mini-grid">
                {subFolderColors.slice(0, 4).map((c, idx) => (
                  <span
                    key={`${c}-${idx}`}
                    className={`super-mini-folder aero-theme-${c}`}
                  />
                ))}
              </span>
            ) : (
              <span className="aero-folder-icon">{icon}</span>
            )}
            <span className="aero-folder-ridges" />
          </span>
        </span>
        <span className="aero-folder-label">{label}</span>
        <span className="aero-folder-count">{countText}</span>
      </button>

      {onEditColor && (
        <button
          type="button"
          className="folder-color-trigger"
          onClick={(e) => {
            e.stopPropagation()
            onEditColor(e)
          }}
          title={`Customize "${label}" folder`}
          aria-label={`Customize ${label} folder`}
        >
          <Palette size={12} />
        </button>
      )}
    </div>
  )
}
