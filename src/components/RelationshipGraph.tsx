import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Sparkles, X, ZoomIn, ZoomOut } from 'lucide-react'
import {
  CLOSENESS_LEVELS,
  CLOSENESS_MAP,
  ClosenessLevel,
  Person,
  Relationship,
} from '../types'
import { getInitials } from '../lib/storage'

interface RelationshipGraphProps {
  people: Person[]
  relationships: Relationship[]
  selectedPersonId: string | null
  focusedPersonId: string | null
  activeTag: string | null
  allTags: { tag: string; count: number }[]
  onSelectPerson: (personId: string) => void
  onClearFocus: () => void
  onSelectTag: (tag: string | null) => void
}

interface NodePos {
  id: string
  x: number
  y: number
  vx: number
  vy: number
}

const NODE_RADIUS = 26

export const RelationshipGraph: React.FC<RelationshipGraphProps> = ({
  people,
  relationships,
  selectedPersonId,
  focusedPersonId,
  activeTag,
  allTags,
  onSelectPerson,
  onClearFocus,
  onSelectTag,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 960, height: 640 })
  const [minCloseness, setMinCloseness] = useState<ClosenessLevel>('cognizant')
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredRelId, setHoveredRelId] = useState<string | null>(null)

  // Camera transform
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)

  // Node positions state
  const positionsRef = useRef<Map<string, NodePos>>(new Map())
  const [, setTick] = useState(0)

  // Dragging state
  const dragNodeRef = useRef<{ id: string; moved: boolean } | null>(null)
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  )

  // Observe container size
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height })
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Filter relationships by minimum closeness rank
  const minRank = CLOSENESS_MAP[minCloseness].rank
  const visibleRelationships = useMemo(
    () =>
      relationships.filter(
        (r) => CLOSENESS_MAP[r.closeness].rank >= minRank
      ),
    [relationships, minRank]
  )

  // Initialize / sync node positions when people list changes
  useEffect(() => {
    const map = positionsRef.current
    const cx = size.width / 2
    const cy = size.height / 2
    const radius = Math.min(size.width, size.height) * 0.3

    const currentIds = new Set(people.map((p) => p.id))
    for (const id of map.keys()) {
      if (!currentIds.has(id)) map.delete(id)
    }

    people.forEach((p, idx) => {
      if (!map.has(p.id)) {
        const angle = (idx / Math.max(people.length, 1)) * Math.PI * 2 - Math.PI / 2
        map.set(p.id, {
          id: p.id,
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        })
      }
    })
  }, [people, size.width, size.height])

  // Gentle force-directed physics simulation
  useEffect(() => {
    if (people.length === 0) return
    let frameId = 0
    let steps = 0

    const step = () => {
      const nodes = Array.from(positionsRef.current.values())
      const nodeMap = positionsRef.current
      const cx = size.width / 2
      const cy = size.height / 2

      // Repulsion between all pairs
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          let dx = b.x - a.x
          let dy = b.y - a.y
          const distSq = dx * dx + dy * dy + 1
          const dist = Math.sqrt(distSq)
          const force = 24000 / distSq
          dx = (dx / dist) * force
          dy = (dy / dist) * force
          a.vx -= dx
          a.vy -= dy
          b.vx += dx
          b.vy += dy
        }
      }

      // Spring attraction along edges (stronger closeness = slightly shorter, tighter pull)
      for (const rel of visibleRelationships) {
        const a = nodeMap.get(rel.sourceId)
        const b = nodeMap.get(rel.targetId)
        if (!a || !b) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const rank = CLOSENESS_MAP[rel.closeness].rank
        const idealLen = 255 - rank * 16
        const stiffness = 0.015 + rank * 0.004
        const pull = (dist - idealLen) * stiffness
        const fx = (dx / dist) * pull
        const fy = (dy / dist) * pull
        a.vx += fx
        a.vy += fy
        b.vx -= fx
        b.vy -= fy
      }

      // Mild gravity toward center
      let maxSpeed = 0
      for (const n of nodes) {
        if (dragNodeRef.current?.id === n.id) {
          n.vx = 0
          n.vy = 0
          continue
        }
        n.vx += (cx - n.x) * 0.008
        n.vy += (cy - n.y) * 0.008
        n.vx *= 0.82
        n.vy *= 0.82
        n.x += n.vx
        n.y += n.vy
        const speed = Math.abs(n.vx) + Math.abs(n.vy)
        if (speed > maxSpeed) maxSpeed = speed
      }

      setTick((t) => (t + 1) % 100000)
      steps++

      if (steps < 220 && (maxSpeed > 0.15 || dragNodeRef.current)) {
        frameId = requestAnimationFrame(step)
      }
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [people, visibleRelationships, size.width, size.height])

  // Reset view cleanly when focusing a person so the full highlighted neighborhood stays centered
  useEffect(() => {
    if (!focusedPersonId) return
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [focusedPersonId])

  // Determine highlighted neighborhood (focused or hovered node)
  const highlightAnchor = hoveredNodeId || focusedPersonId
  const highlightedIds = useMemo(() => {
    if (!highlightAnchor) return null
    const set = new Set<string>([highlightAnchor])
    for (const rel of visibleRelationships) {
      if (rel.sourceId === highlightAnchor) set.add(rel.targetId)
      if (rel.targetId === highlightAnchor) set.add(rel.sourceId)
    }
    return set
  }, [highlightAnchor, visibleRelationships])

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragNodeRef.current) {
      const world = screenToWorld(e.clientX, e.clientY)
      const pos = positionsRef.current.get(dragNodeRef.current.id)
      if (pos) {
        pos.x = world.x
        pos.y = world.y
        dragNodeRef.current.moved = true
        setTick((t) => (t + 1) % 100000)
      }
      return
    }
    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startX
      const dy = e.clientY - panDragRef.current.startY
      setPan({
        x: panDragRef.current.origX + dx,
        y: panDragRef.current.origY + dy,
      })
    }
  }

  const handlePointerUp = () => {
    if (dragNodeRef.current) {
      const { id, moved } = dragNodeRef.current
      dragNodeRef.current = null
      if (!moved) {
        onSelectPerson(id)
      }
    }
    panDragRef.current = null
  }

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const nextZoom = Math.min(2.4, Math.max(0.45, zoom * delta))
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const wx = (mx - pan.x) / zoom
    const wy = (my - pan.y) / zoom
    setZoom(nextZoom)
    setPan({
      x: mx - wx * nextZoom,
      y: my - wy * nextZoom,
    })
  }

  const resetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const hoveredRel = useMemo(
    () => visibleRelationships.find((r) => r.id === hoveredRelId) ?? null,
    [visibleRelationships, hoveredRelId]
  )

  const peopleById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people]
  )

  const focusedPerson = focusedPersonId ? peopleById.get(focusedPersonId) : null

  return (
    <div
      ref={containerRef}
      className="graph-shell"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
    >
      {/* Floating Top Controls */}
      <div className="graph-controls-top">
        <div className="graph-control-group">
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
            Min closeness:
          </span>
          <select
            className="select"
            style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}
            value={minCloseness}
            onChange={(e) => setMinCloseness(e.target.value as ClosenessLevel)}
          >
            {CLOSENESS_LEVELS.map((lvl) => (
              <option key={lvl.value} value={lvl.value}>
                {lvl.value === 'cognizant'
                  ? 'All (Cognizant & up)'
                  : `${lvl.shortLabel} & up`}
              </option>
            ))}
          </select>

          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500, marginLeft: 4 }}>
            <Sparkles size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Knows:
          </span>
          <select
            className="select"
            style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}
            value={activeTag ?? ''}
            onChange={(e) => onSelectTag(e.target.value || null)}
          >
            <option value="">Any topic</option>
            {allTags.map(({ tag, count }) => (
              <option key={tag} value={tag}>
                {tag} ({count})
              </option>
            ))}
          </select>

          {focusedPerson && (
            <button
              type="button"
              className="tag-chip active"
              onClick={onClearFocus}
              style={{ marginLeft: 4 }}
            >
              Focused: {focusedPerson.name}
              <X size={12} />
            </button>
          )}
        </div>

        <div className="graph-control-group">
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => setZoom((z) => Math.min(2.4, z * 1.2))}
            title="Zoom in"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => setZoom((z) => Math.max(0.45, z * 0.82))}
            title="Zoom out"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={resetView}
            title="Reset view"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      {/* Hovered Edge Tooltip */}
      {hoveredRel && (
        <div
          style={{
            position: 'absolute',
            top: 70,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(18, 22, 32, 0.96)',
            border: `1px solid ${CLOSENESS_MAP[hoveredRel.closeness].color}`,
            borderRadius: 10,
            padding: '8px 14px',
            fontSize: 12.5,
            zIndex: 20,
            pointerEvents: 'none',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <strong>
            {peopleById.get(hoveredRel.sourceId)?.name}{' '}
            {hoveredRel.direction === 'mutual' ? '↔' : '→'}{' '}
            {peopleById.get(hoveredRel.targetId)?.name}
          </strong>
          <span
            className="closeness-badge"
            style={{
              background: CLOSENESS_MAP[hoveredRel.closeness].bg,
              color: CLOSENESS_MAP[hoveredRel.closeness].color,
            }}
          >
            {CLOSENESS_MAP[hoveredRel.closeness].shortLabel}
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>{hoveredRel.label}</span>
          {hoveredRel.context && (
            <span style={{ color: 'var(--text-muted)' }}>— {hoveredRel.context}</span>
          )}
        </div>
      )}

      {people.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 80 }}>
          <p>Add a few people and link them to see your visual relationship map.</p>
        </div>
      ) : (
        <svg
          width="100%"
          height="100%"
          style={{
            display: 'block',
            cursor: panDragRef.current ? 'grabbing' : 'grab',
            userSelect: 'none',
          }}
          onPointerDown={(e) => {
            if ((e.target as Element).closest('[data-node-id]')) return
            panDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            }
          }}
        >
          <defs>
            {CLOSENESS_LEVELS.map((lvl) => (
              <marker
                key={lvl.value}
                id={`arrow-${lvl.value}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={lvl.color} />
              </marker>
            ))}

            {people.map((p) => (
              <clipPath key={`clip-${p.id}`} id={`clip-${p.id}`}>
                <circle cx={0} cy={0} r={NODE_RADIUS - 2} />
              </clipPath>
            ))}
          </defs>

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Edges */}
            {visibleRelationships.map((rel) => {
              const a = positionsRef.current.get(rel.sourceId)
              const b = positionsRef.current.get(rel.targetId)
              if (!a || !b) return null

              const meta = CLOSENESS_MAP[rel.closeness]
              const dx = b.x - a.x
              const dy = b.y - a.y
              const dist = Math.sqrt(dx * dx + dy * dy) || 1
              const pad = NODE_RADIUS + 4
              const x1 = a.x + (dx / dist) * pad
              const y1 = a.y + (dy / dist) * pad
              const x2 = b.x - (dx / dist) * (rel.direction === 'one_way' ? pad + 5 : pad)
              const y2 = b.y - (dy / dist) * (rel.direction === 'one_way' ? pad + 5 : pad)

              const isDimmed =
                highlightedIds !== null &&
                !(highlightedIds.has(rel.sourceId) && highlightedIds.has(rel.targetId))
              const isHovered = hoveredRelId === rel.id

              const midX = (x1 + x2) / 2
              const midY = (y1 + y2) / 2

              return (
                <g
                  key={rel.id}
                  style={{
                    opacity: isDimmed ? 0.14 : isHovered ? 1 : 0.85,
                    transition: 'opacity 0.15s ease',
                  }}
                >
                  {/* Wide invisible hit target for easy hover */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="transparent"
                    strokeWidth={16}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredRelId(rel.id)}
                    onMouseLeave={() => setHoveredRelId(null)}
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={meta.color}
                    strokeWidth={isHovered ? meta.lineWidth + 1.5 : meta.lineWidth}
                    strokeDasharray={meta.dashed ? '6 5' : undefined}
                    strokeLinecap="round"
                    markerEnd={
                      rel.direction === 'one_way'
                        ? `url(#arrow-${rel.closeness})`
                        : undefined
                    }
                    pointerEvents="none"
                  />
                  {(isHovered ||
                    (highlightedIds !== null &&
                      highlightedIds.has(rel.sourceId) &&
                      highlightedIds.has(rel.targetId))) && (
                    <g transform={`translate(${midX}, ${midY})`} pointerEvents="none">
                      <rect
                        x={-34}
                        y={-9}
                        width={68}
                        height={18}
                        rx={9}
                        fill="#0b0d12"
                        fillOpacity={0.92}
                        stroke={meta.border}
                        strokeWidth={1}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={meta.color}
                        fontSize={9.5}
                        fontWeight={600}
                      >
                        {meta.shortLabel}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}

            {/* Nodes */}
            {people.map((person) => {
              const pos = positionsRef.current.get(person.id)
              if (!pos) return null

              const matchesTag =
                !activeTag ||
                person.knowledge.some(
                  (k) => k.toLowerCase() === activeTag.toLowerCase()
                )
              const matchesFocus =
                !highlightedIds || highlightedIds.has(person.id)
              const isSelected = selectedPersonId === person.id
              const isFocused = focusedPersonId === person.id
              const isHovered = hoveredNodeId === person.id
              const isDimmed = !matchesTag || !matchesFocus

              return (
                <g
                  key={person.id}
                  data-node-id={person.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  style={{
                    cursor: 'pointer',
                    opacity: isDimmed ? 0.22 : 1,
                    transition: 'opacity 0.15s ease',
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    dragNodeRef.current = { id: person.id, moved: false }
                  }}
                  onMouseEnter={() => setHoveredNodeId(person.id)}
                  onMouseLeave={() => setHoveredNodeId(null)}
                >
                  {/* Selection / Tag highlight halo */}
                  {(isSelected || isFocused || isHovered || (activeTag && matchesTag)) && (
                    <circle
                      r={NODE_RADIUS + 6}
                      fill="none"
                      stroke={activeTag && matchesTag ? '#f59e0b' : '#818cf8'}
                      strokeWidth={2.5}
                      strokeOpacity={0.85}
                    />
                  )}

                  {/* Outer circle */}
                  <circle
                    r={NODE_RADIUS}
                    fill={person.avatarColor}
                    stroke="#121620"
                    strokeWidth={3}
                  />

                  {/* Face photo or initials */}
                  {person.photoUrl ? (
                    <image
                      href={person.photoUrl}
                      x={-(NODE_RADIUS - 2)}
                      y={-(NODE_RADIUS - 2)}
                      width={(NODE_RADIUS - 2) * 2}
                      height={(NODE_RADIUS - 2) * 2}
                      clipPath={`url(#clip-${person.id})`}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  ) : (
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize={13}
                      fontWeight={700}
                    >
                      {getInitials(person.name)}
                    </text>
                  )}

                  {/* Name & Org label */}
                  <text
                    y={NODE_RADIUS + 16}
                    textAnchor="middle"
                    fill="#f1f5f9"
                    fontSize={12}
                    fontWeight={600}
                    style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
                  >
                    {person.name}
                  </text>
                  {person.organization && (
                    <text
                      y={NODE_RADIUS + 30}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize={10.5}
                    >
                      {person.organization}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
      )}

      {/* Legend */}
      <div className="graph-legend">
        {CLOSENESS_LEVELS.map((lvl) => (
          <div key={lvl.value} className="legend-item">
            <span
              className="legend-line"
              style={{
                borderTopColor: lvl.color,
                borderTopWidth: Math.max(2, lvl.lineWidth),
                borderTopStyle: lvl.dashed ? 'dashed' : 'solid',
              }}
            />
            <span>{lvl.shortLabel}</span>
          </div>
        ))}
        <span style={{ opacity: 0.4 }}>|</span>
        <span>Arrow (→) = one-way awareness · Click a face to open profile</span>
      </div>
    </div>
  )
}
