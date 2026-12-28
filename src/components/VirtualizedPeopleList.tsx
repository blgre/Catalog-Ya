import React, { useEffect, useRef, useState } from 'react'
import { Person } from '../types'
import { ResolvedConnection } from '../lib/storage'
import { PersonCard } from './PersonCard'

interface VirtualizedPeopleListProps {
  people: Person[]
  connectionsByPersonId: Map<string, ResolvedConnection[]>
  selectedPersonId: string | null
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  onSelectPerson: (personId: string) => void
  onToggleFavorite: (personId: string) => void
}

const EMPTY_CONNECTIONS: ResolvedConnection[] = []
const ESTIMATED_ROW_HEIGHT = 310 // card (~292px) + 18px gap
const OVERSCAN = 4
const VIRTUALIZE_THRESHOLD = 24

export const VirtualizedPeopleList: React.FC<VirtualizedPeopleListProps> = ({
  people,
  connectionsByPersonId,
  selectedPersonId,
  scrollContainerRef,
  onSelectPerson,
  onToggleFavorite,
}) => {
  const listRef = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState({ start: 0, end: 24 })

  const shouldVirtualize = people.length > VIRTUALIZE_THRESHOLD

  useEffect(() => {
    if (!shouldVirtualize) return
    const scroller = scrollContainerRef.current
    if (!scroller) return

    let rafId = 0

    const computeRange = () => {
      const listEl = listRef.current
      if (!listEl) return
      const scrollerRect = scroller.getBoundingClientRect()
      const listRect = listEl.getBoundingClientRect()
      const offsetIntoList = Math.max(0, scrollerRect.top - listRect.top)
      const viewportH = scroller.clientHeight || 800

      const start = Math.max(
        0,
        Math.floor(offsetIntoList / ESTIMATED_ROW_HEIGHT) - OVERSCAN
      )
      const visibleCount = Math.ceil(viewportH / ESTIMATED_ROW_HEIGHT) + OVERSCAN * 2
      const end = Math.min(people.length, start + visibleCount)

      setRange((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end }
      )
    }

    const onScroll = () => {
      if (rafId) return
      rafId = requestAnimationFrame(() => {
        rafId = 0
        computeRange()
      })
    }

    computeRange()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      scroller.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [shouldVirtualize, people.length, scrollContainerRef])

  if (!shouldVirtualize) {
    return (
      <div className="people-grid">
        {people.map((person) => (
          <PersonCard
            key={person.id}
            person={person}
            connections={connectionsByPersonId.get(person.id) ?? EMPTY_CONNECTIONS}
            selected={selectedPersonId === person.id}
            onSelect={() => onSelectPerson(person.id)}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    )
  }

  const start = Math.min(range.start, Math.max(0, people.length - 1))
  const end = Math.min(people.length, Math.max(range.end, start + 1))
  const topPad = start * ESTIMATED_ROW_HEIGHT
  const bottomPad = Math.max(0, (people.length - end) * ESTIMATED_ROW_HEIGHT)
  const slice = people.slice(start, end)

  return (
    <div ref={listRef} className="people-grid">
      {topPad > 0 && <div style={{ height: topPad, flexShrink: 0 }} aria-hidden="true" />}
      {slice.map((person) => (
        <PersonCard
          key={person.id}
          person={person}
          connections={connectionsByPersonId.get(person.id) ?? EMPTY_CONNECTIONS}
          selected={selectedPersonId === person.id}
          onSelect={() => onSelectPerson(person.id)}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
      {bottomPad > 0 && (
        <div style={{ height: bottomPad, flexShrink: 0 }} aria-hidden="true" />
      )}
    </div>
  )
}
