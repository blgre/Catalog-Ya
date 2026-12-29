import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckSquare, FolderPlus, Maximize2, Move, RotateCcw, Sparkles, X, ZoomIn, ZoomOut } from 'lucide-react'
import {
  CLOSENESS_LEVELS,
  CLOSENESS_MAP,
  ClosenessLevel,
  GraphNodeCoord,
  Person,
  Relationship,
} from '../types'
import { getInitials } from '../lib/storage'
import {
  clearGraphPositionsBinary,
  loadGraphPositionsBinary,
  saveGraphPositionsBinary,
} from '../lib/indexedDb'

interface RelationshipGraphProps {
  people: Person[]
  relationships: Relationship[]
  selectedPersonId: string | null
  focusedPersonId: string | null
  activeTag: string | null
  allTags: { tag: string; count: number }[]
  legacySavedPositions?: Record<string, GraphNodeCoord>
  onLayoutResetToast?: () => void
  onSelectPerson: (personId: string) => void
  onClearFocus: () => void
  onSelectTag: (tag: string | null) => void
  onAddSelectedToGroup: (personIds: string[]) => void
}

interface NodePos {
  id: string
  x: number
  y: number
  vx: number
  vy: number
}

const NODE_RADIUS = 26
const MIN_NODE_DIST = 78
const GRAPH_MIN_CLOSENESS_KEY = 'catalog_ya_graph_min_closeness'

function loadSavedMinCloseness(): ClosenessLevel {
  try {
    const saved = window.localStorage.getItem(GRAPH_MIN_CLOSENESS_KEY)
    if (saved && saved in CLOSENESS_MAP) {
      return saved as ClosenessLevel
    }
  } catch {
    // ignore storage errors
  }
  return 'cognizant'
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export const RelationshipGraph: React.FC<RelationshipGraphProps> = ({
  people,
  relationships,
  selectedPersonId,
  focusedPersonId,
  activeTag,
  allTags,
  legacySavedPositions,
  onLayoutResetToast,
  onSelectPerson,
  onClearFocus,
  onSelectTag,
  onAddSelectedToGroup,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 960, height: 640 })
  const [minCloseness, setMinCloseness] = useState<ClosenessLevel>(loadSavedMinCloseness)

  useEffect(() => {
    try {
      window.localStorage.setItem(GRAPH_MIN_CLOSENESS_KEY, minCloseness)
    } catch {
      // ignore storage errors
    }
  }, [minCloseness])
  const [hoveredRelId, setHoveredRelId] = useState<string | null>(null)
  const [cursorStyle, setCursorStyle] = useState<'grab' | 'grabbing' | 'pointer'>('grab')
  const [selectMode, setSelectMode] = useState(false)
  const [moveClusterMode, setMoveClusterMode] = useState(false)
  const [layoutVersion, setLayoutVersion] = useState(0)
  const [positionsHydrated, setPositionsHydrated] = useState(false)
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([])
  const multiSelectedSetRef = useRef<Set<string>>(new Set())
  const savedPositionsMapRef = useRef<Map<string, GraphNodeCoord>>(new Map())
  const saveTimerRef = useRef<number | null>(null)
  const dirtyPositionsRef = useRef(false)

  // Load packed Float32Array positions directly from dedicated IndexedDB store once on mount
  useEffect(() => {
    let active = true
    loadGraphPositionsBinary()
      .then((map) => {
        if (!active) return
        if (map.size > 0) {
          savedPositionsMapRef.current = map
        } else if (legacySavedPositions) {
          const fallback = new Map<string, GraphNodeCoord>()
          for (const [id, coord] of Object.entries(legacySavedPositions)) {
            fallback.set(id, coord)
          }
          savedPositionsMapRef.current = fallback
        }
        setPositionsHydrated(true)
      })
      .catch(() => {
        if (active) setPositionsHydrated(true)
      })
    return () => {
      active = false
    }
  }, [legacySavedPositions])

  // Flush any pending debounced graph position write immediately on unmount or pagehide
  const flushSavePositionsNow = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    if (!dirtyPositionsRef.current) return
    dirtyPositionsRef.current = false
    const snapshot = new Map<string, GraphNodeCoord>()
    positionsRef.current.forEach((pos, id) => {
      snapshot.set(id, { x: pos.x, y: pos.y })
    })
    savedPositionsMapRef.current = snapshot
    saveGraphPositionsBinary(snapshot).catch(() => {})
  }, [])

  const scheduleSavePositions = useCallback(() => {
    dirtyPositionsRef.current = true
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
    }
    saveTimerRef.current = window.setTimeout(() => {
      flushSavePositionsNow()
    }, 250)
  }, [flushSavePositionsNow])

  useEffect(() => {
    window.addEventListener('pagehide', flushSavePositionsNow)
    return () => {
      window.removeEventListener('pagehide', flushSavePositionsNow)
      flushSavePositionsNow()
    }
  }, [flushSavePositionsNow])

  useEffect(() => {
    multiSelectedSetRef.current = new Set(multiSelectedIds)
    drawRef.current()
  }, [multiSelectedIds])

  // Refs for zero-re-render 60fps Canvas drawing
  const positionsRef = useRef<Map<string, NodePos>>(new Map())
  const cameraRef = useRef({ panX: 0, panY: 0, zoom: 1 })
  const hoveredNodeIdRef = useRef<string | null>(null)
  const hoveredRelIdRef = useRef<string | null>(null)
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map())
  const dragNodeRef = useRef<{
    id: string
    moved: boolean
    startWorldX: number
    startWorldY: number
    clusterStartPos: Map<string, { x: number; y: number }> | null
  } | null>(null)
  const panDragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)

  const minRank = CLOSENESS_MAP[minCloseness].rank
  const visibleRelationships = useMemo(
    () =>
      relationships.filter((r) => CLOSENESS_MAP[r.closeness].rank >= minRank),
    [relationships, minRank]
  )

  const peopleById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people]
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

  // Preload face portrait images into cache
  const drawRef = useRef<() => void>(() => {})
  useEffect(() => {
    const cache = imageCacheRef.current
    const activeUrls = new Set<string>()
    for (const p of people) {
      if (!p.photoUrl) continue
      activeUrls.add(p.photoUrl)
      if (!cache.has(p.photoUrl)) {
        const img = new Image()
        img.onload = () => drawRef.current()
        img.src = p.photoUrl
        cache.set(p.photoUrl, img)
      }
    }
    for (const url of cache.keys()) {
      if (!activeUrls.has(url)) cache.delete(url)
    }
  }, [people])

  // Auto-fit camera to frame all visible nodes cleanly inside viewport
  const fitToScreen = useCallback(() => {
    const nodes = Array.from(positionsRef.current.values())
    if (nodes.length === 0) {
      cameraRef.current = { panX: 0, panY: 0, zoom: 1 }
      drawRef.current()
      return
    }
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const n of nodes) {
      if (n.x < minX) minX = n.x
      if (n.x > maxX) maxX = n.x
      if (n.y < minY) minY = n.y
      if (n.y > maxY) maxY = n.y
    }
    const padX = 120
    const padTop = 95
    const padBottom = 95
    const boxW = Math.max(180, maxX - minX + padX * 2)
    const boxH = Math.max(180, maxY - minY + padTop + padBottom)
    const availW = Math.max(200, size.width)
    const availH = Math.max(200, size.height)
    const zoom = Math.min(1.25, Math.max(0.28, Math.min(availW / boxW, availH / boxH)))
    const midX = (minX + maxX) / 2
    const midY = (minY + maxY) / 2
    cameraRef.current = {
      zoom,
      panX: size.width / 2 - midX * zoom,
      panY: size.height / 2 - midY * zoom,
    }
    drawRef.current()
  }, [size.width, size.height])

  // Core Canvas draw function
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const targetW = Math.round(size.width * dpr)
    const targetH = Math.round(size.height * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)

    const { panX, panY, zoom } = cameraRef.current
    ctx.translate(panX, panY)
    ctx.scale(zoom, zoom)

    const highlightAnchor = hoveredNodeIdRef.current || focusedPersonId
    let highlightedIds: Set<string> | null = null
    if (highlightAnchor) {
      highlightedIds = new Set<string>([highlightAnchor])
      for (const rel of visibleRelationships) {
        if (rel.sourceId === highlightAnchor) highlightedIds.add(rel.targetId)
        if (rel.targetId === highlightAnchor) highlightedIds.add(rel.sourceId)
      }
    }

    const posMap = positionsRef.current
    const activeTagLower = activeTag?.toLowerCase() ?? null

    // 1. Draw Edges
    for (const rel of visibleRelationships) {
      const a = posMap.get(rel.sourceId)
      const b = posMap.get(rel.targetId)
      if (!a || !b) continue

      const meta = CLOSENESS_MAP[rel.closeness]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.hypot(dx, dy) || 1
      const pad = NODE_RADIUS + 4
      if (dist <= pad * 2) continue

      const ux = dx / dist
      const uy = dy / dist
      const x1 = a.x + ux * pad
      const y1 = a.y + uy * pad
      const endPad = rel.direction === 'one_way' ? pad + 6 : pad
      const x2 = b.x - ux * endPad
      const y2 = b.y - uy * endPad

      const isEdgeHovered = hoveredRelIdRef.current === rel.id
      const inHighlight =
        highlightedIds !== null &&
        highlightedIds.has(rel.sourceId) &&
        highlightedIds.has(rel.targetId)
      const isDimmed = highlightedIds !== null && !inHighlight

      ctx.save()
      ctx.globalAlpha = isDimmed ? 0.14 : isEdgeHovered ? 1 : 0.85
      ctx.strokeStyle = meta.color
      ctx.lineWidth = isEdgeHovered ? meta.lineWidth + 1.5 : meta.lineWidth
      ctx.lineCap = 'round'
      if (meta.dashed) ctx.setLineDash([6, 5])

      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()

      // Arrowhead for one-way awareness
      if (rel.direction === 'one_way') {
        ctx.setLineDash([])
        const headLen = 9
        const angle = Math.atan2(y2 - y1, x2 - x1)
        const tipX = b.x - ux * pad
        const tipY = b.y - uy * pad
        ctx.fillStyle = meta.color
        ctx.beginPath()
        ctx.moveTo(tipX, tipY)
        ctx.lineTo(
          tipX - headLen * Math.cos(angle - Math.PI / 6),
          tipY - headLen * Math.sin(angle - Math.PI / 6)
        )
        ctx.lineTo(
          tipX - headLen * Math.cos(angle + Math.PI / 6),
          tipY - headLen * Math.sin(angle + Math.PI / 6)
        )
        ctx.closePath()
        ctx.fill()
      }

      // Edge closeness pill only on hover or focused neighborhood
      if (isEdgeHovered || inHighlight) {
        const midX = (x1 + x2) / 2
        const midY = (y1 + y2) / 2
        ctx.setLineDash([])
        ctx.font = '600 9.5px Inter, system-ui, sans-serif'
        const label = meta.shortLabel
        const tw = ctx.measureText(label).width
        const pw = tw + 14
        const ph = 18
        ctx.fillStyle = 'rgba(11, 13, 18, 0.92)'
        ctx.strokeStyle = meta.border
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(midX - pw / 2, midY - ph / 2, pw, ph, 9)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = meta.color
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, midX, midY + 0.5)
      }

      ctx.restore()
    }

    // 2. Draw Nodes
    const showSubLabels = zoom >= 0.65 || people.length <= 45

    for (const person of people) {
      const pos = posMap.get(person.id)
      if (!pos) continue

      const matchesTag =
        !activeTagLower ||
        person.knowledge.some((k) => k.toLowerCase() === activeTagLower)
      const matchesFocus = !highlightedIds || highlightedIds.has(person.id)
      const isSelected = selectedPersonId === person.id
      const isMultiSelected = multiSelectedSetRef.current.has(person.id)
      const isFocused = focusedPersonId === person.id
      const isHovered = hoveredNodeIdRef.current === person.id
      const isDimmed = !matchesTag || !matchesFocus

      ctx.save()
      ctx.globalAlpha = isDimmed ? 0.22 : 1

      // Highlight halo
      if (
        isMultiSelected ||
        isSelected ||
        isFocused ||
        isHovered ||
        (activeTagLower && matchesTag)
      ) {
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, NODE_RADIUS + 6, 0, Math.PI * 2)
        ctx.strokeStyle = isMultiSelected
          ? '#34d399'
          : activeTagLower && matchesTag
            ? '#f59e0b'
            : '#fb923c'
        ctx.lineWidth = isMultiSelected ? 3.5 : 2.5
        ctx.stroke()
      }

      // Outer circle
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, NODE_RADIUS, 0, Math.PI * 2)
      ctx.fillStyle = person.avatarColor
      ctx.fill()
      ctx.strokeStyle = '#181116'
      ctx.lineWidth = 3
      ctx.stroke()

      // Face portrait or initials
      const img = person.photoUrl
        ? imageCacheRef.current.get(person.photoUrl)
        : undefined
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, NODE_RADIUS - 2, 0, Math.PI * 2)
        ctx.clip()
        const r = NODE_RADIUS - 2
        ctx.drawImage(img, pos.x - r, pos.y - r, r * 2, r * 2)
        ctx.restore()
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.font = '700 13px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(getInitials(person.name), pos.x, pos.y + 0.5)
      }

      // Name & Organization label
      if (showSubLabels || isHovered || isFocused || isSelected) {
        ctx.font = '600 12px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.shadowColor = 'rgba(28, 10, 8, 0.92)'
        ctx.shadowBlur = 7
        ctx.fillStyle = '#fff9f5'
        ctx.fillText(person.name, pos.x, pos.y + NODE_RADIUS + 8)

        if (person.organization && (zoom >= 0.8 || isHovered || isFocused)) {
          ctx.font = '500 10.5px Inter, system-ui, sans-serif'
          ctx.fillStyle = '#f5d5c6'
          ctx.fillText(person.organization, pos.x, pos.y + NODE_RADIUS + 24)
        }
        ctx.shadowBlur = 0
      }

      ctx.restore()
    }

    ctx.restore()
  }, [
    size.width,
    size.height,
    people,
    visibleRelationships,
    selectedPersonId,
    focusedPersonId,
    activeTag,
  ])

  drawRef.current = draw

  // Sync node positions & run clamped force-directed physics directly on Canvas
  useEffect(() => {
    const map = positionsRef.current
    const cx = size.width / 2
    const cy = size.height / 2
    const spreadRadius = Math.max(
      140,
      Math.min(460, Math.sqrt(Math.max(people.length, 1)) * 58)
    )

    if (!positionsHydrated) return

    const currentIds = new Set(people.map((p) => p.id))
    for (const id of map.keys()) {
      if (!currentIds.has(id)) map.delete(id)
    }

    const saved = savedPositionsMapRef.current
    const pinnedIds = new Set<string>()

    people.forEach((p, idx) => {
      const savedCoord = saved.get(p.id)
      if (savedCoord && Number.isFinite(savedCoord.x) && Number.isFinite(savedCoord.y)) {
        pinnedIds.add(p.id)
        if (!map.has(p.id)) {
          map.set(p.id, {
            id: p.id,
            x: savedCoord.x,
            y: savedCoord.y,
            vx: 0,
            vy: 0,
          })
        }
        return
      }
      if (!map.has(p.id)) {
        // Golden-angle spiral placement prevents initial overlapping spikes
        const angle = idx * 2.399963229728653
        const r =
          people.length <= 12
            ? spreadRadius * 0.72
            : spreadRadius * Math.sqrt((idx + 1) / people.length)
        map.set(p.id, {
          id: p.id,
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
          vx: 0,
          vy: 0,
        })
      }
    })

    if (people.length === 0) {
      drawRef.current()
      return
    }

    // If every person already has a saved position, preserve exact layout without re-running physics
    if (pinnedIds.size === people.length) {
      fitToScreen()
      return
    }

    let frameId = 0
    let steps = 0
    const maxSteps = people.length > 80 ? 150 : 200

    const step = () => {
      const nodes = Array.from(map.values())

      // 1. Clamped repulsion + gentle collision separation
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const distSq = dx * dx + dy * dy + 1
          const dist = Math.sqrt(distSq)
          const ux = dx / dist
          const uy = dy / dist

          // Clamped repulsion prevents nodes exploding thousands of pixels away
          let force = Math.min(18000 / distSq, 10)
          if (dist < MIN_NODE_DIST) {
            force += (MIN_NODE_DIST - dist) * 0.14
          }

          a.vx -= ux * force
          a.vy -= uy * force
          b.vx += ux * force
          b.vy += uy * force
        }
      }

      // 2. Spring attraction along edges
      for (const rel of visibleRelationships) {
        const a = map.get(rel.sourceId)
        const b = map.get(rel.targetId)
        if (!a || !b) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist = Math.hypot(dx, dy) || 1
        const rank = CLOSENESS_MAP[rel.closeness].rank
        const idealLen = 225 - rank * 16
        const stiffness = 0.016 + rank * 0.004
        const pull = Math.max(-12, Math.min(12, (dist - idealLen) * stiffness))
        const fx = (dx / dist) * pull
        const fy = (dy / dist) * pull
        a.vx += fx
        a.vy += fy
        b.vx -= fx
        b.vy -= fy
      }

      // 3. Centering gravity + damping (keep user-pinned nodes rock-solid)
      let maxSpeed = 0
      for (const n of nodes) {
        if (dragNodeRef.current?.id === n.id || pinnedIds.has(n.id)) {
          n.vx = 0
          n.vy = 0
          continue
        }
        n.vx = (n.vx + (cx - n.x) * 0.01) * 0.8
        n.vy = (n.vy + (cy - n.y) * 0.01) * 0.8
        n.x += n.vx
        n.y += n.vy
        const speed = Math.abs(n.vx) + Math.abs(n.vy)
        if (speed > maxSpeed) maxSpeed = speed
      }

      steps++
      // Auto-fit once early and once when layout finishes settling
      if (steps === 24 || steps === maxSteps || maxSpeed <= 0.18) {
        fitToScreen()
      } else {
        drawRef.current()
      }

      if (steps < maxSteps && (maxSpeed > 0.18 || dragNodeRef.current)) {
        frameId = requestAnimationFrame(step)
      }
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [people, visibleRelationships, size.width, size.height, fitToScreen, layoutVersion, positionsHydrated])

  // Redraw when selection/focus/tag changes
  useEffect(() => {
    draw()
  }, [draw])

  // Auto-fit cleanly when focusing a person
  useEffect(() => {
    if (focusedPersonId) fitToScreen()
  }, [focusedPersonId, fitToScreen])

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const { panX, panY, zoom } = cameraRef.current
    return {
      x: (clientX - rect.left - panX) / zoom,
      y: (clientY - rect.top - panY) / zoom,
    }
  }

  const findNodeAt = (wx: number, wy: number): string | null => {
    const posMap = positionsRef.current
    // Check in reverse draw order so top nodes win
    for (let i = people.length - 1; i >= 0; i--) {
      const p = people[i]
      const pos = posMap.get(p.id)
      if (!pos) continue
      if (Math.hypot(wx - pos.x, wy - pos.y) <= NODE_RADIUS + 4) {
        return p.id
      }
    }
    return null
  }

  const findEdgeAt = (wx: number, wy: number): string | null => {
    const posMap = positionsRef.current
    const threshold = 9 / cameraRef.current.zoom
    for (const rel of visibleRelationships) {
      const a = posMap.get(rel.sourceId)
      const b = posMap.get(rel.targetId)
      if (!a || !b) continue
      if (pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y) <= threshold) {
        return rel.id
      }
    }
    return null
  }

  // Precompute adjacency list once per relationship change for O(V+E) cluster drags
  const adjacencyMap = useMemo(() => {
    const adj = new Map<string, string[]>()
    for (const rel of visibleRelationships) {
      let s = adj.get(rel.sourceId)
      if (!s) {
        s = []
        adj.set(rel.sourceId, s)
      }
      let t = adj.get(rel.targetId)
      if (!t) {
        t = []
        adj.set(rel.targetId, t)
      }
      s.push(rel.targetId)
      t.push(rel.sourceId)
    }
    return adj
  }, [visibleRelationships])

  const getConnectedComponent = useCallback(
    (startId: string): string[] => {
      const visited = new Set<string>([startId])
      const queue = [startId]
      while (queue.length > 0) {
        const cur = queue.shift()!
        const neighbors = adjacencyMap.get(cur)
        if (!neighbors) continue
        for (const n of neighbors) {
          if (!visited.has(n)) {
            visited.add(n)
            queue.push(n)
          }
        }
      }
      return Array.from(visited)
    },
    [adjacencyMap]
  )

  const handlePointerDown = (e: React.PointerEvent) => {
    const world = screenToWorld(e.clientX, e.clientY)
    const hitNode = findNodeAt(world.x, world.y)
    if (hitNode) {
      let clusterStartPos: Map<string, { x: number; y: number }> | null = null
      if (moveClusterMode || e.altKey || e.ctrlKey) {
        const componentIds = getConnectedComponent(hitNode)
        clusterStartPos = new Map()
        for (const id of componentIds) {
          const pos = positionsRef.current.get(id)
          if (pos) clusterStartPos.set(id, { x: pos.x, y: pos.y })
        }
      }
      dragNodeRef.current = {
        id: hitNode,
        moved: false,
        startWorldX: world.x,
        startWorldY: world.y,
        clusterStartPos,
      }
      setCursorStyle('grabbing')
      return
    }
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: cameraRef.current.panX,
      origY: cameraRef.current.panY,
    }
    setCursorStyle('grabbing')
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragNodeRef.current) {
      const world = screenToWorld(e.clientX, e.clientY)
      const drag = dragNodeRef.current
      const dx = world.x - drag.startWorldX
      const dy = world.y - drag.startWorldY
      if (Math.hypot(dx, dy) > 2) {
        drag.moved = true
      }

      if (drag.clusterStartPos) {
        drag.clusterStartPos.forEach((orig, id) => {
          const pos = positionsRef.current.get(id)
          if (pos) {
            pos.x = orig.x + dx
            pos.y = orig.y + dy
          }
        })
        drawRef.current()
        return
      }

      const pos = positionsRef.current.get(drag.id)
      if (pos) {
        pos.x = world.x
        pos.y = world.y
        drawRef.current()
      }
      return
    }

    if (panDragRef.current) {
      cameraRef.current.panX =
        panDragRef.current.origX + (e.clientX - panDragRef.current.startX)
      cameraRef.current.panY =
        panDragRef.current.origY + (e.clientY - panDragRef.current.startY)
      drawRef.current()
      return
    }

    // Hover hit-testing
    const world = screenToWorld(e.clientX, e.clientY)
    const hitNode = findNodeAt(world.x, world.y)
    const hitEdge = hitNode ? null : findEdgeAt(world.x, world.y)

    const nodeChanged = hoveredNodeIdRef.current !== hitNode
    const edgeChanged = hoveredRelIdRef.current !== hitEdge

    if (nodeChanged || edgeChanged) {
      hoveredNodeIdRef.current = hitNode
      hoveredRelIdRef.current = hitEdge
      setHoveredRelId(hitEdge)
      setCursorStyle(hitNode || hitEdge ? 'pointer' : 'grab')
      drawRef.current()
    }
  }

  const handlePointerUp = (e?: React.PointerEvent) => {
    if (dragNodeRef.current) {
      const { id, moved } = dragNodeRef.current
      dragNodeRef.current = null
      if (moved) {
        scheduleSavePositions()
      } else {
        if (selectMode || e?.shiftKey) {
          setMultiSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
          )
        } else {
          onSelectPerson(id)
        }
      }
    }
    panDragRef.current = null
    setCursorStyle(hoveredNodeIdRef.current ? 'pointer' : 'grab')
  }

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const cam = cameraRef.current
    const nextZoom = Math.min(2.6, Math.max(0.22, cam.zoom * delta))
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const wx = (mx - cam.panX) / cam.zoom
    const wy = (my - cam.panY) / cam.zoom
    cam.zoom = nextZoom
    cam.panX = mx - wx * nextZoom
    cam.panY = my - wy * nextZoom
    drawRef.current()
  }

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current
    const nextZoom = Math.min(2.6, Math.max(0.22, cam.zoom * factor))
    const cx = size.width / 2
    const cy = size.height / 2
    const wx = (cx - cam.panX) / cam.zoom
    const wy = (cy - cam.panY) / cam.zoom
    cam.zoom = nextZoom
    cam.panX = cx - wx * nextZoom
    cam.panY = cy - wy * nextZoom
    drawRef.current()
  }

  const hoveredRel = useMemo(
    () => visibleRelationships.find((r) => r.id === hoveredRelId) ?? null,
    [visibleRelationships, hoveredRelId]
  )

  const focusedPerson = focusedPersonId ? peopleById.get(focusedPersonId) : null

  return (
    <div
      ref={containerRef}
      className="graph-shell"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
    >
      {/* Floating Top Controls */}
      <div
        className="graph-controls-top"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="graph-control-group">
          <span
            style={{
              fontSize: 12,
              color: 'var(--text-secondary)',
              fontWeight: 500,
            }}
          >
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

          <span
            style={{
              fontSize: 12,
              color: 'var(--text-secondary)',
              fontWeight: 500,
              marginLeft: 4,
            }}
          >
            <Sparkles
              size={12}
              style={{ verticalAlign: '-1px', marginRight: 4 }}
            />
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
            className={`btn btn-sm ${moveClusterMode ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMoveClusterMode((m) => !m)
              setSelectMode(false)
            }}
            title="Drag any person to move their entire connected cluster together (or hold Alt/Ctrl while dragging)"
          >
            <Move size={14} />
            {moveClusterMode ? 'Moving Cluster' : 'Move Cluster'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${selectMode ? 'btn-add-green' : 'btn-ghost'}`}
            onClick={() => {
              setMoveClusterMode(false)
              setSelectMode((s) => {
                if (s) setMultiSelectedIds([])
                return !s
              })
            }}
            title="Select multiple faces to add them to a group (or Shift+Click)"
          >
            <CheckSquare size={14} />
            {selectMode ? 'Selecting' : 'Select'}
          </button>

          {multiSelectedIds.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-add-green"
                onClick={() => {
                  onAddSelectedToGroup(multiSelectedIds)
                  setMultiSelectedIds([])
                  setSelectMode(false)
                }}
              >
                <FolderPlus size={14} />
                Add {multiSelectedIds.length} to Group
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost btn-icon"
                onClick={() => setMultiSelectedIds([])}
                title="Clear selection"
              >
                <X size={13} />
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => zoomBy(1.2)}
            title="Zoom in"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => zoomBy(0.82)}
            title="Zoom out"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={fitToScreen}
            title="Auto-fit all people to screen"
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost btn-icon"
            onClick={() => {
              if (saveTimerRef.current !== null) {
                window.clearTimeout(saveTimerRef.current)
                saveTimerRef.current = null
              }
              dirtyPositionsRef.current = false
              positionsRef.current.clear()
              savedPositionsMapRef.current.clear()
              clearGraphPositionsBinary().catch(() => {})
              onLayoutResetToast?.()
              setLayoutVersion((v) => v + 1)
            }}
            title="Reset saved positions and auto-arrange graph"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Hovered Edge Tooltip */}
      {hoveredRel && (
        <div
          className="graph-edge-tooltip"
          style={{
            borderLeft: `4px solid ${CLOSENESS_MAP[hoveredRel.closeness].color}`,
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
              borderRadius: 3,
            }}
          >
            {CLOSENESS_MAP[hoveredRel.closeness].shortLabel}
          </span>
          <span style={{ color: '#334155', fontWeight: 500 }}>
            {hoveredRel.label}
          </span>
          {hoveredRel.context && (
            <span style={{ color: '#5b6b82' }}>
              — {hoveredRel.context}
            </span>
          )}
        </div>
      )}

      {people.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 80 }}>
          <p>
            Add a few people and link them to see your visual relationship map.
          </p>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            cursor: cursorStyle,
            touchAction: 'none',
          }}
        />
      )}

      {/* Legend */}
      <div
        className="graph-legend"
        onPointerDown={(e) => e.stopPropagation()}
      >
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
        <span>Arrow (→) = one-way · Alt+Drag (or Move Cluster) moves a whole connected group</span>
      </div>
    </div>
  )
}
