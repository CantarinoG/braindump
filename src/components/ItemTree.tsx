import { useState } from 'react'
import type { Data } from '../lib/useData'
import type { Strings } from '../lib/i18n'
import type { Category, Item } from '../lib/types'

const CATEGORIES: Category[] = ['task', 'idea', 'other']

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
  const closed = data.items
    .filter((i) => i.status !== 'open')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  if (!closed.length) return <p className="empty">{t.emptyHistory}</p>
  return (
    <ul className="tree">
      {closed.map((i) => <ItemCard key={i.id} item={i} data={data} t={t} showChildren={false} />)}
    </ul>
  )
}

function ItemCard({ item, data, t, parent, showChildren = true }: { item: Item; data: Data; t: Strings; parent?: Item; showChildren?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? '')
  const [detail, setDetail] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const details = data.details.filter((d) => d.item_id === item.id)
  const children = showChildren ? data.items.filter((i) => i.parent_id === item.id && i.status === 'open') : []
  const closed = item.status !== 'open'

  function saveEdit() {
    data.updateItem(item.id, { title: title.trim() || item.title, description: description.trim() || null })
    setEditing(false)
  }

  function submitDetail(e: React.FormEvent) {
    e.preventDefault()
    if (!detail.trim()) return
    data.addDetail(item.id, detail.trim())
    setDetail('')
  }

  return (
    <li className={`item ${item.status}`}>
      <div className="item-row">
        <button
          className={`check ${item.status}`}
          aria-label={closed ? t.reopen : t.markDone}
          onClick={() => data.setStatus(item.id, closed ? 'open' : 'done')}
        >
          {item.status === 'done' ? '✓' : item.status === 'dropped' ? '×' : ''}
        </button>
        <button className="item-main" onClick={() => setExpanded(!expanded)}>
          {parent && <span className="crumb">{parent.title} ›</span>}
          <span className="title">{item.title}</span>
          {!expanded && item.description && <span className="desc">{item.description}</span>}
          <span className="meta">
            {closed && <span className={`tag ${item.status}`}>{item.status === 'done' ? t.done : t.dropped}</span>}
            {closed && <span className="tag">{t[item.category]}</span>}
            {details.length > 0 && <span className="count">📝 {details.length}</span>}
            {children.length > 0 && <span className="count">↳ {children.length}</span>}
          </span>
        </button>
      </div>

      {expanded && (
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
            item.description && <p className="desc-full">{item.description}</p>
          )}

          {details.length > 0 && (
            <ul className="details">
              {details.map((d) => (
                <li key={d.id}>
                  <span>{d.content}</span>
                  <button className="x" aria-label={t.delete} onClick={() => data.deleteDetail(d.id)}>×</button>
                </li>
              ))}
            </ul>
          )}
          <form className="add-detail" onSubmit={submitDetail}>
            <input placeholder={t.addDetail} value={detail} onChange={(e) => setDetail(e.target.value)} />
          </form>

          <div className="actions">
            {!editing && <button onClick={() => setEditing(true)}>{t.edit}</button>}
            {closed
              ? <button onClick={() => data.setStatus(item.id, 'open')}>{t.reopen}</button>
              : <button onClick={() => data.setStatus(item.id, 'dropped')}>{t.drop}</button>}
            <select value={item.category} aria-label={t.moveTo} onChange={(e) => data.updateItem(item.id, { category: e.target.value as Category })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t.moveTo}: {t[c]}</option>)}
            </select>
            <button className="danger" onClick={() => (confirmDelete ? data.deleteItem(item.id) : setConfirmDelete(true))}>
              {confirmDelete ? t.deleteConfirm : t.delete}
            </button>
          </div>
        </div>
      )}

      {children.length > 0 && (
        <ul className="tree children">
          {children.map((c) => <ItemCard key={c.id} item={c} data={data} t={t} />)}
        </ul>
      )}
    </li>
  )
}
