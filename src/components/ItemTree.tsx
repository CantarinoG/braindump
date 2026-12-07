import { useState } from 'react'
import type { Data } from '../lib/useData'
import type { Strings } from '../lib/i18n'
import type { Category, Item } from '../lib/types'
import { Icon } from './icons'
import { useToast } from './ui'

const CATEGORIES: Category[] = ['task', 'idea', 'other']

const byCreated = (a: Item, b: Item) => a.created_at.localeCompare(b.created_at)

export function CategoryList({ category, data, t }: { category: Category; data: Data; t: Strings }) {
  const open = data.items.filter((i) => i.status === 'open')
  const byId = new Map(data.items.map((i) => [i.id, i]))
  // Top level: items of this category whose parent isn't an open item of the same category.
  const roots = open.filter((i) => {
    if (i.category !== category) return false
    const parent = i.parent_id ? byId.get(i.parent_id) : undefined
    return !parent || parent.status !== 'open' || parent.category !== category
  })
  if (!roots.length) return <p className="empty">{t.nothing}</p>
  return (
    <ul className="tree">
      {roots.map((i) => <ItemCard key={i.id} item={i} data={data} t={t} parent={i.parent_id ? byId.get(i.parent_id) : undefined} />)}
    </ul>
  )
}

export function History({ data, t }: { data: Data; t: Strings }) {
  const byId = new Map(data.items.map((i) => [i.id, i]))
  const closed = data.items
    .filter((i) => i.status !== 'open')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  if (!closed.length) return <p className="empty">{t.emptyHistory}</p>
  return (
    <ul className="tree">
      {closed.map((i) => (
        <ItemCard key={i.id} item={i} data={data} t={t} showSteps={false} parent={i.parent_id ? byId.get(i.parent_id) : undefined} />
      ))}
    </ul>
  )
}

/**
 * One item with everything visible at a glance: description, notes, and its sub-items as a checklist of steps.
 * Top-level items render as cards; steps render as compact rows inside their parent's card.
 */
function ItemCard({ item, data, t, parent, depth = 0, showSteps = true }: {
  item: Item; data: Data; t: Strings; parent?: Item; depth?: number; showSteps?: boolean
}) {
  const [menu, setMenu] = useState(false)
  const toast = useToast()

  const notes = data.details.filter((d) => d.item_id === item.id)
  const steps = showSteps
    ? data.items.filter((i) => i.parent_id === item.id && i.status !== 'dropped').sort(byCreated)
    : []
  const doneSteps = steps.filter((s) => s.status === 'done').length
  const closed = item.status !== 'open'
  const isStep = depth > 0

  function changeStatus(status: Item['status']) {
    const previous = item.status
    data.setStatus(item.id, status)
    const text = status === 'done' ? t.markedDone : status === 'dropped' ? t.markedDropped : t.reopened
    toast(`${text}: ${item.title}`, { action: { label: t.undo, run: () => data.setStatus(item.id, previous) } })
  }

  return (
    <li className={`item ${item.status} ${isStep ? 'step' : 'card'}`}>
      <div className="item-row">
        <button
          className={`check ${item.status}`}
          aria-label={closed ? t.reopen : t.markDone}
          onClick={() => changeStatus(closed ? 'open' : 'done')}
        >
          {item.status === 'done' && <Icon name="check" size={isStep ? 13 : 15} />}
          {item.status === 'dropped' && <Icon name="close" size={14} />}
        </button>
        <div className="item-main" onClick={() => setMenu(!menu)}>
          {parent && !isStep && <span className="crumb">{parent.title} ›</span>}
          <span className="title">{item.title}</span>
          {item.description && <span className="desc">{item.description}</span>}
          {closed && !isStep && (
            <span className="meta">
              <span className={`tag ${item.status}`}>{item.status === 'done' ? t.done : t.dropped}</span>
              <span className="tag">{t[item.category]}</span>
            </span>
          )}
          {notes.length > 0 && !menu && (
            <ul className="notes">
              {notes.map((d) => <li key={d.id}>{d.content}</li>)}
            </ul>
          )}
        </div>
        <button className={`icon more ${menu ? 'on' : ''}`} aria-label={t.options} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icon name="more" size={20} />
        </button>
      </div>

      {menu && <ItemMenu item={item} data={data} t={t} onStatus={changeStatus} onClose={() => setMenu(false)} />}

      {steps.length > 0 && (
        <div className="steps">
          {!isStep && (
            <div className="progress" aria-label={`${doneSteps}/${steps.length}`}>
              <span className="bar"><span style={{ width: `${(doneSteps / steps.length) * 100}%` }} /></span>
              <span className="muted">{doneSteps}/{steps.length}</span>
            </div>
          )}
          <ul className="tree">
            {steps.map((s) => <ItemCard key={s.id} item={s} data={data} t={t} depth={depth + 1} />)}
          </ul>
        </div>
      )}
    </li>
  )
}

/** Actions for one item: edit, add a step or a note, give up, move, delete. */
function ItemMenu({ item, data, t, onStatus, onClose }: {
  item: Item; data: Data; t: Strings; onStatus: (s: Item['status']) => void; onClose: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? '')
  const [step, setStep] = useState('')
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const toast = useToast()
  const notes = data.details.filter((d) => d.item_id === item.id)
  const closed = item.status !== 'open'

  function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3000)
      return
    }
    data.deleteItem(item.id)
    toast(`${t.deleted}: ${item.title}`)
  }

  function saveEdit() {
    data.updateItem(item.id, { title: title.trim() || item.title, description: description.trim() || null })
    setEditing(false)
    toast(t.saved)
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

  function submitNote(e: React.FormEvent) {
    e.preventDefault()
    if (!note.trim()) return
    data.addDetail(item.id, note.trim())
    setNote('')
    toast(t.detailAdded)
  }

  return (
    <div className="item-body">
      {editing ? (
        <div className="edit">
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="row">
            <button className="primary" onClick={saveEdit}>{t.save}</button>
            <button className="ghost" onClick={() => setEditing(false)}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <>
          {!closed && (
            <form className="add-inline" onSubmit={submitStep}>
              <Icon name="plus" size={16} />
              <input placeholder={t.addStep} value={step} onChange={(e) => setStep(e.target.value)} enterKeyHint="done" />
            </form>
          )}
          <form className="add-inline" onSubmit={submitNote}>
            <Icon name="list" size={16} />
            <input placeholder={t.addDetail} value={note} onChange={(e) => setNote(e.target.value)} enterKeyHint="done" />
          </form>
          {notes.length > 0 && (
            <ul className="notes editable">
              {notes.map((d) => (
                <li key={d.id}>
                  <span>{d.content}</span>
                  <button className="x" aria-label={t.delete} onClick={() => data.deleteDetail(d.id)}><Icon name="close" size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="actions">
        {!editing && <button onClick={() => setEditing(true)}><Icon name="edit" size={16} />{t.edit}</button>}
        {closed
          ? <button onClick={() => { onStatus('open'); onClose() }}><Icon name="undo" size={16} />{t.reopen}</button>
          : <button onClick={() => { onStatus('dropped'); onClose() }}><Icon name="close" size={16} />{t.drop}</button>}
        <select value={item.category} aria-label={t.moveTo} onChange={(e) => data.updateItem(item.id, { category: e.target.value as Category })}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t.moveTo}: {t[c]}</option>)}
        </select>
        <button className={`danger ${confirmDelete ? 'confirm' : ''}`} onClick={remove}>
          <Icon name="trash" size={16} />{confirmDelete ? t.deleteConfirm : t.delete}
        </button>
      </div>
    </div>
  )
}
