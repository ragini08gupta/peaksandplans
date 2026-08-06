import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Modal, Button, showToast } from '../ui'

const REL_TYPES = [
  { id: 'FS', label: 'Finish → Start', short: 'FS', color: '#e74c3c',
    desc: 'Task B cannot start until Task A finishes. Most common — e.g. Foundation must finish before Frame can start.' },
  { id: 'SS', label: 'Start → Start',  short: 'SS', color: '#3b82f6',
    desc: 'Both tasks must start at the same time. e.g. MEP Rough-in starts when Structural Frame starts.' },
  { id: 'FF', label: 'Finish → Finish', short: 'FF', color: '#8b5cf6',
    desc: 'Both tasks must finish together. e.g. Inspections finish when their dependent work finishes.' },
  { id: 'SF', label: 'Start → Finish',  short: 'SF', color: '#2ecc71',
    desc: 'Task B cannot finish until Task A starts. Rare — used for just-in-time scheduling.' },
]

// ── Fetch relations for a project ─────────────────────────────────
export async function fetchRelations(projectId) {
  const { data, error } = await supabase
    .from('task_relations')
    .select('*, from_task:tasks!task_relations_from_task_id_fkey(id,title,start_date,due_date,status), to_task:tasks!task_relations_to_task_id_fkey(id,title,start_date,due_date,status)')
    .eq('project_id', projectId)
  if (error) throw error
  return data || []
}

export async function createRelation({ projectId, fromTaskId, toTaskId, relationType, lagDays = 0, userId }) {
  // Prevent circular self-reference
  if (fromTaskId === toTaskId) throw new Error('A task cannot depend on itself')
  const { data, error } = await supabase
    .from('task_relations')
    .upsert({
      project_id: projectId,
      from_task_id: fromTaskId,
      to_task_id: toTaskId,
      relation_type: relationType,
      lag_days: lagDays,
      created_by: userId,
    }, { onConflict: 'from_task_id,to_task_id' })
    .select().single()
  if (error) throw error
  return data
}

export async function deleteRelation(id) {
  const { error } = await supabase.from('task_relations').delete().eq('id', id)
  if (error) throw error
}

// ── Relation Badge ─────────────────────────────────────────────────
function RelBadge({ type, size = 'sm' }) {
  const rel = REL_TYPES.find(r => r.id === type)
  if (!rel) return null
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[10px]'
  return (
    <span className={`font-bold rounded ${pad}`}
      style={{ background: rel.color + '22', color: rel.color, border: `1px solid ${rel.color}44` }}>
      {rel.short}
    </span>
  )
}

// ── Task Relations Panel (shown inside Board DetailPanel) ──────────
export function TaskRelationsPanel({ task, tasks, projectId, refetch }) {
  const { user } = useAuth()
  const [relations, setRelations]     = useState([])
  const [showAdd, setShowAdd]         = useState(false)
  const [selectedFrom, setSelectedFrom] = useState('')
  const [selectedTo, setSelectedTo]   = useState(task?.id || '')
  const [relType, setRelType]         = useState('FS')
  const [lagDays, setLagDays]         = useState(0)
  const [loading, setLoading]         = useState(false)

  const loadRelations = useCallback(async () => {
    if (!projectId || !task) return
    try {
      const all = await fetchRelations(projectId)
      // Show only relations involving this task
      setRelations(all.filter(r => r.from_task_id === task.id || r.to_task_id === task.id))
    } catch (e) { console.error(e) }
  }, [projectId, task?.id])

  useEffect(() => { loadRelations() }, [loadRelations])

  async function handleAdd() {
    if (!selectedFrom || !selectedTo) return showToast('Select both tasks', 'error')
    if (selectedFrom === selectedTo) return showToast('Cannot link a task to itself', 'error')
    setLoading(true)
    try {
      await createRelation({
        projectId, fromTaskId: selectedFrom, toTaskId: selectedTo,
        relationType: relType, lagDays: parseInt(lagDays) || 0, userId: user.id
      })
      showToast(`✓ ${relType} relation added`, 'success')
      setShowAdd(false)
      loadRelations()
      refetch()
    } catch (e) { showToast(e.message, 'error') }
    finally { setLoading(false) }
  }

  async function handleDelete(id) {
    await deleteRelation(id)
    showToast('Relation removed')
    loadRelations()
    refetch()
  }

  const otherTasks = tasks.filter(t => t.id !== task?.id)

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">Task relations</p>
        <button onClick={() => setShowAdd(!showAdd)}
          className="text-[10px] text-gold-400 hover:text-gold-300 flex items-center gap-1 transition-colors">
          <i className="ti ti-plus text-[10px]"/>Add relation
        </button>
      </div>

      {/* Add relation form */}
      {showAdd && (
        <div className="bg-zinc-800/50 border border-zinc-700 rounded-xl p-3 mb-3 space-y-2.5">
          {/* Type selector */}
          <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-wide mb-1.5">Relation type</p>
            <div className="grid grid-cols-2 gap-1.5">
              {REL_TYPES.map(r => (
                <button key={r.id} onClick={() => setRelType(r.id)}
                  className={`text-[10px] font-bold py-1.5 px-2 rounded-lg border transition-all text-left`}
                  style={relType === r.id
                    ? { background: r.color + '22', borderColor: r.color, color: r.color }
                    : { background: 'transparent', borderColor: '#3f3f46', color: '#71717a' }}>
                  <span className="block">{r.short}</span>
                  <span className="font-normal text-[9px] opacity-80">{r.label}</span>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-zinc-500 mt-1.5 leading-relaxed">
              {REL_TYPES.find(r => r.id === relType)?.desc}
            </p>
          </div>

          {/* From / To */}
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-wide block mb-1">From task (predecessor)</label>
            <select value={selectedFrom} onChange={e => setSelectedFrom(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-gold-500 font-sans">
              <option value="">Select task…</option>
              {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-wide block mb-1">To task (successor)</label>
            <select value={selectedTo} onChange={e => setSelectedTo(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-gold-500 font-sans">
              <option value="">Select task…</option>
              {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-wide block mb-1">Lag (days, optional)</label>
            <input type="number" value={lagDays} onChange={e => setLagDays(e.target.value)}
              placeholder="0 = no buffer"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-gold-500"/>
          </div>
          <div className="flex gap-2 pt-1">
            <Button size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={handleAdd} disabled={loading}>
              {loading ? 'Adding…' : 'Add relation'}
            </Button>
          </div>
        </div>
      )}

      {/* Relations list */}
      {relations.length === 0 && !showAdd && (
        <p className="text-[11px] text-zinc-700 italic py-1">No relations — use the button above to link tasks</p>
      )}
      {relations.map(r => {
        const isFrom = r.from_task_id === task.id
        const other  = isFrom ? r.to_task : r.from_task
        const arrow  = isFrom ? '→' : '←'
        return (
          <div key={r.id} className="flex items-center gap-2 py-1.5 border-b border-zinc-800 last:border-0 group">
            <RelBadge type={r.relation_type}/>
            <span className="text-[11px] text-zinc-400 flex-1 truncate">
              {isFrom ? 'Leads' : 'Follows'} {arrow} <span className="text-zinc-200">{other?.title}</span>
            </span>
            {r.lag_days !== 0 && (
              <span className="text-[9px] text-zinc-600">{r.lag_days > 0 ? `+${r.lag_days}d` : `${r.lag_days}d`}</span>
            )}
            <button onClick={() => handleDelete(r.id)}
              className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all text-xs">
              <i className="ti ti-x"/>
            </button>
          </div>
        )
      })}
    </div>
  )
}

export { RelBadge, REL_TYPES }
export default TaskRelationsPanel
