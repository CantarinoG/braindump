import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Data } from '../lib/useData'
import { fill, type Strings } from '../lib/i18n'
import type { Item } from '../lib/types'
import { Icon } from './icons'
import { ClearButton, useAttempt, useToast } from './ui'

/** Undo runs seconds later, so it must act on the data as it is by then. */
function useLatest(data: Data) {
  const ref = useRef(data)
  ref.current = data
  return ref
}

const byCreated = (a: Item, b: Item) => a.created_at.localeCompare(b.created_at)

/** `over`: id of the item it would go under, null for top level, undefined for nowhere valid. */
type Drag = { item: Item; x: number; y: number; over: string | null | undefined }
type DragApi = { drag: Drag | null; start: (e: React.PointerEvent, item: Item) => void }
const DragContext = createContext<DragApi | null>(null)

const HOLD_MS = 350 // touch: hold this long before dragging, so a swipe still scrolls
const SLOP_PX = 8

/**
 * Drag an item onto another to make it a step of it, or onto the top bar to take it out of its project.
 * Mouse drags start after a small move; touch drags start after a short hold.
 */
function useDragToMove(data: Data, t: Strings): DragApi {
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const toast = useToast()
  const attempt = useAttempt()
  const latest = useLatest(data)
  const update = (d: Drag | null) => { dragRef.current = d; setDrag(d) }

  // Once a touch drag is on, keep the page from scrolling under the finger.
  useEffect(() => {
    const stopScroll = (e: TouchEvent) => { if (dragRef.current) e.preventDefault() }
    window.addEventListener('touchmove', stopScroll, { passive: false })
    return () => window.removeEventListener('touchmove', stopScroll)
  }, [])

  function targetAt(x: number, y: number, item: Item): string | null | undefined {
    // Look through every layer under the pointer: overlays (extensions, the ghost) may sit on top.
    const el = document.elementsFromPoint(x, y).map((e) => e.closest<HTMLElement>('[data-drop]')).find(Boolean)
    if (!el) return undefined
    const id = el.dataset.drop || null
    if (id === null) return item.parent_id ? null : undefined
    const byId = new Map(data.items.map((i) => [i.id, i]))
    // Not onto itself, its current parent, or anything inside it (that would make a loop).
    for (let cur = byId.get(id); cur; cur = cur.parent_id ? byId.get(cur.parent_id) : undefined) {
      if (cur.id === item.id) return undefined
    }
    return id === item.parent_id ? undefined : id
  }

  function start(e: React.PointerEvent, item: Item) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, select, textarea, a')) return
    const touch = e.pointerType !== 'mouse'
    const x0 = e.clientX, y0 = e.clientY
    let x = x0, y = y0
    let timer: number | undefined

    const begin = () => {
      update({ item, x, y, over: targetAt(x, y, item) })
      navigator.vibrate?.(15)
    }
    const move = (ev: PointerEvent) => {
      x = ev.clientX; y = ev.clientY
      const d = dragRef.current
      if (!d) {
        const far = Math.hypot(x - x0, y - y0) > SLOP_PX
        if (far && touch) finish() // it's a scroll, not a drag
        else if (far) begin()
        return
      }
      if (y < 60) window.scrollBy(0, -12)
      else if (y > window.innerHeight - 60) window.scrollBy(0, 12)
      update({ ...d, x, y, over: targetAt(x, y, item) })
    }
    const finish = (ev?: Event) => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('contextmenu', noMenu)
      const d = dragRef.current
      if (!d) return
      update(null)
      // The release would otherwise count as a tap and open the item's menu.
      const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
      if (ev?.type !== 'pointerup' || d.over === undefined) return
      const previous = item.parent_id
      const target = d.over ? data.items.find((i) => i.id === d.over) : undefined
      attempt(data.updateItem(item.id, { parent_id: d.over }), () => toast(`${t.moveTo}: ${target ? target.title : t.noProject}`, {
        action: { label: t.undo, run: () => attempt(latest.current.updateItem(item.id, { parent_id: previous })) },
      }))
    }
    const noMenu = (ev: Event) => ev.preventDefault()

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    if (touch) {
      window.addEventListener('contextmenu', noMenu)
      timer = window.setTimeout(begin, HOLD_MS)
    }
  }

  return { drag, start }
}

/** Every open top-level item (projects and standalone things), most recently active first. */
export function ProjectList({ data, t }: { data: Data; t: Strings }) {
  const dnd = useDragToMove(data, t)
  const byId = new Map(data.items.map((i) => [i.id, i]))
  const isRoot = (i: Item) => {
    const parent = i.parent_id ? byId.get(i.parent_id) : undefined
    return !parent || parent.status !== 'open'
  }
  // A project counts as active when it or anything inside it changed.
  const lastActivity = new Map<string, string>()
  for (const i of data.items) {
    let root: Item | undefined = i
    while (root?.parent_id && byId.get(root.parent_id)) root = byId.get(root.parent_id)
    const at = i.updated_at > i.created_at ? i.updated_at : i.created_at
    if (root && at > (lastActivity.get(root.id) ?? '')) lastActivity.set(root.id, at)
  }
  const roots = data.items
    .filter((i) => i.status === 'open' && isRoot(i))
    .sort((a, b) => (lastActivity.get(b.id) ?? '').localeCompare(lastActivity.get(a.id) ?? ''))
  if (!roots.length) return <p className="sub">{t.nothing}</p>
  const drag = dnd.drag
  return (
    <DragContext.Provider value={dnd}>
      {drag?.item.parent_id && (
        <div className={`drop-root ${drag.over === null ? 'over' : ''}`} data-drop="">
          <Icon name="up" size={16} />{t.noProject}
        </div>
      )}
      <ul>
        {roots.map((i) => <ItemCard key={i.id} item={i} data={data} t={t} parent={i.parent_id ? byId.get(i.parent_id) : undefined} />)}
      </ul>
      {drag && <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>{drag.item.title}</div>}
    </DragContext.Provider>
  )
}

export function History({ data, t }: { data: Data; t: Strings }) {
  const byId = new Map(data.items.map((i) => [i.id, i]))
  const closed = data.items
    .filter((i) => i.status !== 'open')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  if (!closed.length) return <p className="sub">{t.emptyHistory}</p>
  // Deleting an item takes everything under it along, so keep finished items that still hold open steps.
  const hasOpenInside = (id: string): boolean =>
    data.items.some((i) => i.parent_id === id && (i.status === 'open' || hasOpenInside(i.id)))
  const erasable = closed.filter((i) => !hasOpenInside(i.id)).map((i) => i.id)
  return (
    <>
      <div className="section top">
        <span className="sub">{fill(t.finished, { n: closed.length })}</span>
        {erasable.length > 0 && <ClearButton label={t.clearHistory} confirm={t.clearConfirm} done={t.cleared} run={() => data.deleteItems(erasable)} />}
      </div>
      <ul>
        {closed.map((i) => (
          <ItemCard key={i.id} item={i} data={data} t={t} showSteps={false} parent={i.parent_id ? byId.get(i.parent_id) : undefined} />
        ))}
      </ul>
    </>
  )
}

/**
 * One item with everything visible at a glance: description and its sub-items as a checklist of steps.
 * Top-level items render as cards; steps render as compact rows inside their parent's card; history is a plain list.
 */
function ItemCard({ item, data, t, parent, depth = 0, showSteps = true }: {
  item: Item; data: Data; t: Strings; parent?: Item; depth?: number; showSteps?: boolean
}) {
  const [menu, setMenu] = useState(false)
  const toast = useToast()
  const attempt = useAttempt()
  const latest = useLatest(data)
  const dnd = useContext(DragContext)
  const dragging = dnd?.drag?.item.id === item.id
  const over = dnd?.drag?.over === item.id

  const steps = showSteps
    ? data.items.filter((i) => i.parent_id === item.id && i.status !== 'dropped').sort(byCreated)
    : []
  const doneSteps = steps.filter((s) => s.status === 'done').length
  const closed = item.status !== 'open'
  const isStep = depth > 0

  function changeStatus(status: Item['status']) {
    const previous = item.status
    const text = status === 'done' ? t.markedDone : status === 'dropped' ? t.markedDropped : t.reopened
    attempt(data.setStatus(item.id, status), () =>
      toast(`${text}: ${item.title}`, { action: { label: t.undo, run: () => attempt(latest.current.setStatus(item.id, previous)) } }))
  }

  return (
    <li className={`item ${item.status} ${isStep ? 'step' : showSteps ? 'card' : 'past'}${dragging ? ' dragging' : ''}${over ? ' drop-over' : ''}`}
      data-drop={dnd && !closed ? item.id : undefined}>
      <div className="item-row" onPointerDown={dnd && !closed ? (e) => dnd.start(e, item) : undefined}>
        <button
          className="tick"
          aria-label={closed ? t.reopen : t.markDone}
          onClick={() => changeStatus(closed ? 'open' : 'done')}
        >
          <i>
            {item.status === 'done' && <Icon name="check" size={isStep ? 13 : 15} />}
            {item.status === 'dropped' && <Icon name="close" size={14} />}
          </i>
        </button>
        <div className="item-main" onClick={() => setMenu(!menu)}>
          {parent && !isStep && <span className="sub">{parent.title}</span>}
          <span className="title">{item.title}</span>
          {item.description && <span className="sub desc">{item.description}</span>}
        </div>
        {closed && !isStep && <span className="sub result">{item.status === 'done' ? t.done : t.dropped}</span>}
        <button className="more" aria-label={t.options} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icon name="more" size={20} />
        </button>
      </div>

      {menu && <ItemMenu item={item} data={data} t={t} onStatus={changeStatus} onClose={() => setMenu(false)} />}

      {steps.length > 0 && (
        <>
          {!isStep && (
            <div className="progress" aria-label={`${doneSteps}/${steps.length}`}>
              <span className="bar"><span style={{ width: `${(doneSteps / steps.length) * 100}%` }} /></span>
              <span className="sub">{doneSteps}/{steps.length}</span>
            </div>
          )}
          <ul className="steps">
            {steps.map((s) => <ItemCard key={s.id} item={s} data={data} t={t} depth={depth + 1} />)}
          </ul>
        </>
      )}
    </li>
  )
}

/** Actions for one item: edit, add a step, give up, move, delete. */
function ItemMenu({ item, data, t, onStatus, onClose }: {
  item: Item; data: Data; t: Strings; onStatus: (s: Item['status']) => void; onClose: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? '')
  const [step, setStep] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const toast = useToast()
  const attempt = useAttempt()
  const closed = item.status !== 'open'

  // Where this item can move: any open top-level item except itself (moving under its own sub-items would loop).
  const byId = new Map(data.items.map((i) => [i.id, i]))
  const isInside = (i: Item): boolean => !!i.parent_id && (i.parent_id === item.id || (byId.has(i.parent_id) && isInside(byId.get(i.parent_id)!)))
  const targets = data.items
    .filter((i) => i.status === 'open' && i.id !== item.id && !isInside(i) && (!i.parent_id || byId.get(i.parent_id)?.status !== 'open'))
    .sort((a, b) => a.title.localeCompare(b.title))

  function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3000)
      return
    }
    attempt(data.deleteItem(item.id), () => toast(`${t.deleted}: ${item.title}`))
  }

  function saveEdit() {
    attempt(data.updateItem(item.id, { title: title.trim() || item.title, description: description.trim() || null }), () => {
      setEditing(false)
      toast(t.saved)
    })
  }

  async function submitStep(e: React.FormEvent) {
    e.preventDefault()
    if (!step.trim()) return
    try {
      await data.addStep(item, step.trim())
      setStep('')
      toast(t.stepAdded)
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), { kind: 'error' })
    }
  }

  return (
    <div className="menu">
      {editing ? (
        <div className="stack">
          <input aria-label={t.title} value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea aria-label={t.description} placeholder={t.description} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          <button className="btn main wide" onClick={saveEdit}>{t.save}</button>
          <button className="btn quiet wide" onClick={() => setEditing(false)}>{t.cancel}</button>
        </div>
      ) : (
        !closed && (
          <form onSubmit={submitStep}>
            <input aria-label={t.addStep} placeholder={t.addStep} value={step} onChange={(e) => setStep(e.target.value)} enterKeyHint="done" />
          </form>
        )
      )}

      {!editing && <div className="actions">
        <button onClick={() => setEditing(true)}><Icon name="edit" size={18} />{t.edit}</button>
        {closed
          ? <button onClick={() => { onStatus('open'); onClose() }}><Icon name="undo" size={18} />{t.reopen}</button>
          : <button onClick={() => { onStatus('dropped'); onClose() }}><Icon name="close" size={18} />{t.drop}</button>}
        <button className="bad" onClick={remove}><Icon name="trash" size={18} />{confirmDelete ? t.sure : t.delete}</button>
      </div>}
      {!editing && <select value={item.parent_id ?? ''} aria-label={t.moveTo}
        onChange={(e) => { attempt(data.updateItem(item.id, { parent_id: e.target.value || null })); onClose() }}>
        <option value="">{t.moveTo}: {t.noProject}</option>
        {targets.map((p) => <option key={p.id} value={p.id}>{t.moveTo}: {p.title}</option>)}
      </select>}
    </div>
  )
}
