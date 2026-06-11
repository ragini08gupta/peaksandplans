import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { updateTask } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Spinner, Empty, Modal, Input, Button, showToast } from '../ui'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const BAR_COLORS = ['#c17f24','#e8b84b','#a06518','#d4a843','#b8860b','#f5d98a','#8b6914','#e0a030']

function EditGanttModal({ open, onClose, task, projectId, onSaved }) {
  const { user } = useAuth()
  const [start, setStart] = useState(task?.gantt_start ?? 0)
  const [end, setEnd]     = useState(task?.gantt_end ?? 2)
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (end <= start) return showToast('End month must be after start month','error')
    setSaving(true)
    try {
      await updateTask(task.id, { gantt_start: parseInt(start), gantt_end: parseInt(end) }, projectId, user.id)
      showToast('✓ Timeline updated','success')
      onSaved(); onClose()
    } catch(e) { showToast(e.message,'error') }
    finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Edit timeline — ${task?.title}`}>
      <div className="space-y-4">
        <p className="text-xs text-zinc-500">Set the start and end month (0 = Jan, 11 = Dec)</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide block mb-1">Start month</label>
            <select value={start} onChange={e=>setStart(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-gold-500">
              {MONTHS.map((m,i)=><option key={i} value={i}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide block mb-1">End month</label>
            <select value={end} onChange={e=>setEnd(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-gold-500">
              {MONTHS.map((m,i)=><option key={i} value={i}>{m}</option>)}
            </select>
          </div>
        </div>
        <div className="bg-zinc-800 rounded-xl p-3">
          <p className="text-xs text-zinc-400 mb-1">Preview</p>
          <div className="h-6 bg-zinc-900 rounded relative overflow-hidden">
            <div className="absolute top-1/2 -translate-y-1/2 h-4 rounded bg-gold-500"
              style={{left:`${(parseInt(start)/12)*100}%`, width:`${((parseInt(end)-parseInt(start))/12)*100}%`}}/>
          </div>
          <div className="flex justify-between text-[9px] text-zinc-700 mt-1">
            {MONTHS.map(m=><span key={m}>{m}</span>)}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>{saving?'Saving…':'Update timeline'}</Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Timeline() {
  const { currentProject } = useProject()
  const { tasks, loading, refetch } = useTasks()
  const [editTask, setEditTask] = useState(null)

  if (!currentProject) return <div className="p-6"><Empty icon="timeline" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  const today     = new Date()
  const todayPct  = ((today.getMonth() + today.getDate()/31) / 12) * 100

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-display text-base font-medium text-white">Project timeline — {currentProject.name}</h2>
        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-1.5"><div className="w-3 h-px bg-red-500"/><span>Today ({today.toLocaleDateString('en-IN',{day:'numeric',month:'short'})})</span></div>
          <div className="flex items-center gap-1.5"><i className="ti ti-pencil text-gold-500 text-xs"/><span>Click bar to edit dates</span></div>
        </div>
      </div>

      <Card className="overflow-hidden">
        {/* Header */}
        <div className="flex border-b border-zinc-800 bg-zinc-800/50">
          <div className="w-52 flex-shrink-0 px-4 py-2.5 border-r border-zinc-800 text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">Task</div>
          <div className="flex flex-1">
            {MONTHS.map(m=><div key={m} className="flex-1 text-center text-[10px] text-zinc-600 py-2.5 border-r border-zinc-800/50 last:border-0 font-medium">{m}</div>)}
          </div>
        </div>

        {tasks.length===0
          ? <div className="py-12 text-center text-sm text-zinc-600">No tasks yet — add tasks from the Board view</div>
          : tasks.map((task,i)=>{
              const s   = task.gantt_start ?? 0
              const e   = task.gantt_end   ?? 2
              const left  = (s/12)*100
              const width = ((e-s)/12)*100
              const locked  = task.dependency && task.dependency.status !== 'complete'
              const complete = task.status === 'complete'
              const checks   = task.checklist_items || []
              const pct      = checks.length ? Math.round(checks.filter(c=>c.is_done).length/checks.length*100) : 0

              return (
                <div key={task.id} className="flex items-center border-b border-zinc-800/50 last:border-0 hover:bg-zinc-800/20 transition-colors" style={{minHeight:48}}>
                  <div className="w-52 flex-shrink-0 px-4 py-2 border-r border-zinc-800/50">
                    <div className="flex items-center gap-2">
                      {task.assignee && (
                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-black flex-shrink-0 font-bold"
                          style={{background:task.assignee.avatar_color||'#c17f24',fontSize:8}}>
                          {task.assignee.initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-200 truncate">{task.title}</p>
                        <p className="text-[10px] text-zinc-600">
                          {task.phase}
                          {locked && <span className="text-amber-500 ml-1">· 🔒 blocked</span>}
                          {complete && <span className="text-green-500 ml-1">· ✓</span>}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 relative" style={{height:48}}>
                    {/* Today line */}
                    <div className="absolute top-0 bottom-0 w-px bg-red-500/40 pointer-events-none z-10" style={{left:`${todayPct}%`}}/>
                    {/* Month grid lines */}
                    {MONTHS.map((_,mi)=>(
                      <div key={mi} className="absolute top-0 bottom-0 w-px bg-zinc-800/50 pointer-events-none" style={{left:`${(mi/12)*100}%`}}/>
                    ))}

                    {/* Gantt bar */}
                    <button
                      onClick={()=>setEditTask(task)}
                      title="Click to edit timeline"
                      className="absolute top-1/2 -translate-y-1/2 rounded-lg flex items-center overflow-hidden z-10 hover:brightness-110 transition-all cursor-pointer group"
                      style={{
                        left:`${left}%`, width:`${Math.max(width,3)}%`,
                        height:22,
                        background: complete ? '#2a2a2a' : BAR_COLORS[i%BAR_COLORS.length],
                        opacity: complete ? 0.4 : 1,
                        border: `1px solid ${complete?'#333':BAR_COLORS[i%BAR_COLORS.length]}`,
                        minWidth: 8,
                      }}>
                      {/* Progress fill */}
                      {!complete && pct > 0 && (
                        <div className="absolute inset-0 bg-black/20 rounded-lg" style={{left:`${pct}%`}}/>
                      )}
                      <span className="text-[9px] font-bold text-black/70 px-1.5 whitespace-nowrap overflow-hidden z-10 relative">
                        {task.phase} {pct>0?`${pct}%`:''}
                      </span>
                      <i className="ti ti-pencil text-[9px] text-black/50 absolute right-1 opacity-0 group-hover:opacity-100"/>
                    </button>
                  </div>
                </div>
              )
            })
        }
      </Card>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-4 flex-wrap">
        {['Structural','Design','Finishing','MEP','Envelope'].map((phase,i)=>(
          <div key={phase} className="flex items-center gap-1.5 text-xs text-zinc-500">
            <div className="w-3 h-2 rounded-sm" style={{background:BAR_COLORS[i]}}/>
            {phase}
          </div>
        ))}
      </div>

      {editTask && (
        <EditGanttModal open={!!editTask} onClose={()=>setEditTask(null)}
          task={editTask} projectId={currentProject.id} onSaved={refetch}/>
      )}
    </div>
  )
}
