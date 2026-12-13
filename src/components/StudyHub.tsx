import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { db, remove, type Book, type StudyType } from '../lib/db'
import { addBook, finishBook, groupTypes, NO_GROUP, reopenBook, saveStudyType } from '../lib/hub'
import { studySummary } from '../lib/goals'
import { requestFocus } from '../lib/focus'
import { shortDay } from '../lib/dates'

const EMOJIS = ['📚', '📖', '✍️', '🗣️', '🎧', '👄', '🔤', '🧩', '🃏', '🎬', '📝', '💬']

/** Study Hub: só categorias e tempo. Nada de cadastrar conteúdo. */
export function StudyHub({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useLiveQuery(async () => {
    const [sum, books] = await Promise.all([studySummary(), db.books.toArray()])
    return { sum, books: books.filter((b) => !b.deleted_at) }
  }, [])
  const [edit, setEdit] = useState<Partial<StudyType> | null>(null)
  const [title, setTitle] = useState('')
  if (!data) return <Sheet open={open} onClose={onClose} title="Study Hub"><p className="empty">…</p></Sheet>
  const groups = groupTypes(data.sum.types)
  const groupNames = groups.map(([g]) => g).filter((g) => g !== NO_GROUP)
  const weekH = Math.round((data.sum.weekMin / 60) * 10) / 10
  const reading = data.books.filter((b) => !b.finished_on).sort((a, b) => (a.created_at || '') < (b.created_at || '') ? 1 : -1)
  const finished = data.books.filter((b) => b.finished_on).sort((a, b) => (a.finished_on! < b.finished_on! ? 1 : -1))

  return (
    <Sheet open={open} onClose={onClose} title="Study Hub">
      <div className="hub">
        <div className="hub-week">
          <b>{weekH}h</b><span>this week · goal {data.sum.goalH}h</span>
          <i className="bar"><em style={{ width: `${Math.min(100, (weekH / Math.max(1, data.sum.goalH)) * 100)}%` }} /></i>
        </div>

        {groups.map(([g, types]) => (
          <section key={g} className="hub-group">
            <h3>{g}</h3>
            <ul className="list">
              {types.map((t) => {
                const min = Math.round(data.sum.byType.get(t.id) || 0)
                return (
                  <li key={t.id} className="hub-row">
                    <button className="hub-name" onClick={() => { haptic(); setEdit(t) }} aria-label={`Edit ${t.name}`}>
                      <span aria-hidden>{t.emoji || '📚'}</span><b>{t.name}</b><small>{min ? `${min} min this week` : 'not yet this week'}</small>
                    </button>
                    <button className="play" aria-label={`Focus on ${t.name}`} onClick={() => { haptic(); onClose(); requestFocus({ label: t.name, emoji: t.emoji || '📚', studyTypeId: t.id, minutes: 25 }) }}>▶<Tick /></button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        <button className="btn soft wide" onClick={() => setEdit({ name: '', emoji: '📚', grp: groupNames[0] || '' })}>+ Add a study category</button>

        <section className="hub-group">
          <h3>📖 Reading</h3>
          <p className="small muted">Just the book’s name. Check off “read” on Today each day you read.</p>
          {reading.map((b) => <BookRow key={b.id} b={b} />)}
          <form className="book-add" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; haptic(); await addBook(title); setTitle(''); toast('Happy reading 📖') }}>
            <input value={title} placeholder="What are you reading?" maxLength={200} onChange={(e) => setTitle(e.target.value)} aria-label="Book title" />
            <button className="btn primary" disabled={!title.trim()}>Add</button>
          </form>
          {finished.length > 0 && <>
            <h4 className="small">Finished ({finished.length}) 🎉</h4>
            <ul className="list finished">
              {finished.map((b) => <li key={b.id}><span aria-hidden>📕</span><div><b>{b.title}</b><small>Finished {shortDay(b.finished_on!)}</small></div>
                <button className="link small" onClick={() => { haptic(); reopenBook(b) }}>Reading again</button></li>)}
            </ul>
          </>}
        </section>
      </div>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit category' : 'New study category'}
        actions={<>
          {edit?.id && <button className="btn ghost danger" onClick={async () => { await remove('study_session_types', edit.id!); haptic(); toast('Category removed. Your minutes stay in your history'); setEdit(null) }}>Delete</button>}
          <button className="btn primary" disabled={!edit?.name?.trim()} onClick={async () => { await saveStudyType(edit as StudyType); haptic(); setEdit(null) }}>Save</button>
        </>}>
        {edit && <>
          <label className="field"><span>Name</span><input value={edit.name || ''} maxLength={60} placeholder="e.g. Listening practice" onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <div className="emoji-row">{EMOJIS.map((em) => <button type="button" key={em} className={edit.emoji === em ? 'on' : ''} onClick={() => setEdit({ ...edit, emoji: em })}>{em}</button>)}</div>
          <label className="field"><span>Group</span>
            <input list="study-groups" value={edit.grp || ''} placeholder="e.g. General English" maxLength={60} onChange={(e) => setEdit({ ...edit, grp: e.target.value })} />
            <datalist id="study-groups">{groupNames.map((g) => <option key={g} value={g} />)}</datalist>
          </label>
        </>}
      </Sheet>
    </Sheet>
  )
}

function BookRow({ b }: { b: Book }) {
  return (
    <div className="book card">
      <span aria-hidden>📖</span><b>{b.title}</b>
      <button className="btn soft" onClick={async () => { haptic(2); await finishBook(b); toast(`You finished “${b.title}”! 🎉📚`) }}>Finished<Tick /></button>
    </div>
  )
}
