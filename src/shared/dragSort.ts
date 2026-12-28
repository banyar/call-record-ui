import { useState, type DragEvent } from 'react'

/** The list with the item at `from` moved to position `to` (the others shift). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = list.slice()
  if (from === to || from < 0 || to < 0 || from >= out.length || to >= out.length) return out
  const [item] = out.splice(from, 1)
  out.splice(to, 0, item)
  return out
}

/**
 * Drag-and-drop sorting on the browser's own drag events (no library).
 * Spread rowProps(i) on each row; onMove(from, to) runs once on drop.
 * dropLine(i) says where to draw the drop marker: 'before', 'after' or null.
 */
export function useDragSort(onMove: (from: number, to: number) => void, enabled = true) {
  const [from, setFrom] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const reset = () => { setFrom(null); setOver(null) }
  const rowProps = (i: number) => enabled ? {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(i)) // Firefox starts a drag only with data
      setFrom(i)
    },
    onDragOver: (e: DragEvent) => {
      if (from === null) return // something else is dragged here (a file, text)
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (over !== i) setOver(i)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      if (from !== null && from !== i) onMove(from, i)
      reset()
    },
    onDragEnd: reset,
  } : {}
  const dropLine = (i: number): 'before' | 'after' | null =>
    from === null || over !== i || from === i ? null : from > i ? 'before' : 'after'
  return { rowProps, dropLine, dragging: from }
}
