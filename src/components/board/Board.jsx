import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { useComments, useTeam, createTask, updateTask, deleteTask, toggleCheck, addChecklistItem, deleteChecklistItem, postComment, deleteComment } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Avatar, PriorityBadge, ProgressBar, Modal, Input, Select, Textarea, Button, Spinner, Empty, showToast } from '../ui'
import { supabase } from '../../lib/supabase'
import TaskRelationsPanel from '../relations/TaskRelations'

const COLS = [
  {id:'todo',       label:'To Do',       color:'#555'},
  {id:'inprogress', label:'In Progress', color:'#c17f24'},
  {id:'blocked',    label:'Blocked',     color:'#e74c3c'},
  {id:'complete',   label:'Complete',    color:'#2ecc71'},
]

function TaskCard({ task, onClick }) {
  const checks = task.checklist_items||[]
  const done   = checks.filter(c=>c.is_done).length
  const pct    = checks.length ? (done/checks.length)*100 : 0
  const locked = task.dependency && task.dependency.status !== 'complete'
  return (
    <div onClick={()=>onClick(task)}
      className="bg-zinc-900 border border-zinc-800 hover:border-gold-500/40 rounded-xl p-3 mb-2 cursor-pointer transition-all fade-up">
      {locked && (
        <div className="flex items-center gap-1.5 text-[10px] text-amber-400 mb-2 bg-amber-950/30 border border-amber-900/30 rounded-lg px-2 py-1">
          <i className="ti ti-lock text-xs"/> Blocked by: <span className="font-medium truncate">{task.dependency.title?.slice(0,30)}</span>
        </div>
      )}
      {task._subProjectName && (
        <div className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 mb-1.5 inline-block">
          {task._subProjectName}
        </div>
      )}
      <p className="text-sm font-medium text-white mb-2 leading-snug">{task.title}</p>
      <div className="flex flex-wrap gap-1 mb-2">
        <PriorityBadge priority={task.priority}/>
        {task.phase && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gold-500/10 text-gold-400 border border-gold-500/20">{task.phase}</span>}
      </div>
      {(task.start_date || task.due_date) && (
        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mb-2">
          <i className="ti ti-calendar text-[10px]"/>
          {task.start_date && <span>{task.start_date}</span>}
          {task.start_date && task.due_date && <span className="text-zinc-700">→</span>}
          {task.due_date && <span>{task.due_date}</span>}
        </div>
      )}
      {checks.length>0 && (
        <>
          {checks.slice(0,3).map(c=>(
            <div key={c.id} className="flex items-center gap-1.5 text-[11px] text-zinc-500 py-0.5">
              <i className={`ti ti-${c.is_done?'circle-check-filled text-gold-500':'circle'} text-xs`}/>
              <span className={c.is_done?'line-through opacity-40':''}>{c.title}</span>
            </div>
          ))}
          {checks.length>3 && <p className="text-[10px] text-zinc-600 mt-0.5">+{checks.length-3} more</p>}
          <ProgressBar value={pct} className="mt-2"/>
        </>
      )}
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-800">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          {task.assignee
            ? <><Avatar initials={task.assignee.initials} color={task.assignee.avatar_color} size={18}/><span>{task.assignee.full_name}</span></>
            : <span>Unassigned</span>}
        </div>
      </div>
    </div>
  )
}

function AssigneeRow({ task, projectId, refetch }) {
  const { user } = useAuth()
  const { members } = useTeam(projectId)
  async function handleChange(assignee_id) {
    await updateTask(task.id, { assignee_id: assignee_id || null }, projectId, user.id)
    refetch()
  }
  return (
    <div className="flex justify-between items-center py-1.5">
      <span className="text-zinc-500">Assignee</span>
      <select defaultValue={task.assignee?.id || ''} onChange={e=>handleChange(e.target.value)}
        className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white font-sans outline-none focus:border-gold-500 cursor-pointer max-w-[160px]">
        <option value="">Unassigned</option>
        {members.filter(m=>m.profile).map(m=>(
          <option key={m.profile.id} value={m.profile.id}>{m.profile.full_name}</option>
        ))}
      </select>
    </div>
  )
}

function SubtaskDateRow({ item, onUpdate }) {
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState(item.start_date||'')
  const [end, setEnd]     = useState(item.end_date||'')
  async function save() {
    await supabase.from('checklist_items').update({ start_date: start||null, end_date: end||null }).eq('id', item.id)
    setEditing(false); onUpdate()
  }
  if (!editing) {
    return (
      <button onClick={()=>setEditing(true)} className="text-[10px] text-zinc-700 hover:text-gold-400 mt-0.5 transition-colors flex items-center gap-1">
        <i className="ti ti-calendar text-[10px]"/>
        {item.start_date||item.end_date
          ? <span>{item.start_date||'?'} → {item.end_date||'?'}</span>
          : <span>Set dates</span>
        }
      </button>
    )
  }
  return (
    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
      <input type="date" value={start} onChange={e=>setStart(e.target.value)}
        className="bg-zinc-700 border border-zinc-600 rounded px-1.5 py-0.5 text-[10px] text-white outline-none focus:border-gold-500 w-28"/>
      <span className="text-zinc-600 text-[10px]">→</span>
      <input type="date" value={end} onChange={e=>setEnd(e.target.value)}
        className="bg-zinc-700 border border-zinc-600 rounded px-1.5 py-0.5 text-[10px] text-white outline-none focus:border-gold-500 w-28"/>
      <button onClick={save} className="text-[10px] bg-gold-500 text-black px-2 py-0.5 rounded font-semibold hover:bg-gold-400 transition-colors">Save</button>
      <button onClick={()=>setEditing(false)} className="text-[10px] text-zinc-500 hover:text-white transition-colors">Cancel</button>
    </div>
  )
}

function DetailPanel({ taskId, tasks, onClose, projectId, refetch }) {
  const { user } = useAuth()
  const task = tasks.find(t=>t.id===taskId)
  const { comments, refetch:refetchComments } = useComments(taskId)
  const [commentText, setCommentText] = useState('')
  const [posting, setPosting]         = useState(false)
  const [newCheckText, setNewCheckText] = useState('')
  const [addingCheck, setAddingCheck]   = useState(false)
  const [editingDates, setEditingDates] = useState(false)
  const [startDate, setStartDate] = useState(task?.start_date || '')
  const [endDate, setEndDate]     = useState(task?.due_date || '')

  if (!task) return null
  const checks = task.checklist_items||[]
  const done   = checks.filter(c=>c.is_done).length

  async function handleToggle(itemId, isDone) { await toggleCheck(itemId, isDone, user.id); refetch() }
  async function handleStatusChange(status) {
    if (task.dependency && task.dependency.status!=='complete' && status==='complete')
      return showToast('Cannot complete — dependency not done','error')
    await updateTask(task.id, {status}, projectId, user.id); refetch()
  }
  async function handleSaveDates() {
    try {
      await updateTask(task.id, {
        start_date: startDate||null, due_date: endDate||null,
        gantt_start: startDate ? new Date(startDate).getMonth() : task.gantt_start,
        gantt_end:   endDate   ? new Date(endDate).getMonth()   : task.gantt_end,
      }, projectId, user.id)
      setEditingDates(false); showToast('✓ Dates updated','success'); refetch()
    } catch(e) { showToast(e.message,'error') }
  }
  async function handleComment() {
    if (!commentText.trim()) return
    setPosting(true)
    try { await postComment(task.id, commentText, user.id); setCommentText(''); refetchComments() }
    catch(e) { showToast(e.message,'error') }
    finally { setPosting(false) }
  }
  async function handleDeleteComment(id) { await deleteComment(id); refetchComments() }
  async function handleAddCheck() {
    if (!newCheckText.trim()) return
    setAddingCheck(true)
    try { await addChecklistItem(task.id, newCheckText); setNewCheckText(''); refetch() }
    catch(e) { showToast(e.message,'error') }
    finally { setAddingCheck(false) }
  }
  async function handleDeleteCheck(id) { await deleteChecklistItem(id); refetch() }
  async function handleDelete() {
    if (!confirm('Delete this task permanently?')) return
    await deleteTask(task.id); onClose(); refetch(); showToast('Task deleted')
  }

  return (
    <div className="fixed inset-0 sm:inset-auto sm:right-0 sm:top-0 sm:bottom-0 sm:w-[420px] bg-zinc-900 border-l border-zinc-800 z-40 flex flex-col slide-in">
      <div className="flex items-center gap-3 p-3 sm:p-4 border-b border-zinc-800">
        <i className="ti ti-subtask text-gold-500 text-base"/>
        <p className="flex-1 text-sm font-medium text-white truncate">{task.title}</p>
        <button onClick={handleDelete} className="text-zinc-600 hover:text-red-400 transition-colors mr-1"><i className="ti ti-trash text-sm"/></button>
        <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors"><i className="ti ti-x"/></button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-3">Details</p>
          <div className="space-y-2 text-xs">
            {[
              {label:'Phase', value:task.phase||'—'},
              {label:'Priority', value:<PriorityBadge priority={task.priority}/>},
              {label:'Cost estimate', value:task.cost_estimate||'—'},
              {label:'Vendor', value:task.vendor||'—'},
            ].map(r=>(
              <div key={r.label} className="flex justify-between items-center py-1.5 border-b border-zinc-800">
                <span className="text-zinc-500">{r.label}</span>
                <span className="font-medium text-white">{r.value}</span>
              </div>
            ))}

            <div className="py-1.5 border-b border-zinc-800">
              <div className="flex justify-between items-center">
                <span className="text-zinc-500">Task dates</span>
                <button onClick={()=>setEditingDates(!editingDates)}
                  className="text-[10px] text-gold-400 hover:text-gold-300 transition-colors flex items-center gap-1">
                  <i className="ti ti-pencil text-[10px]"/>{editingDates ? 'Cancel' : 'Edit'}
                </button>
              </div>
              {!editingDates ? (
                <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                  <div className="flex items-center gap-1 bg-zinc-800 rounded-lg px-2 py-1">
                    <i className="ti ti-calendar-event text-gold-500 text-xs"/>
                    <span className="text-zinc-300">{task.start_date || 'No start'}</span>
                  </div>
                  <i className="ti ti-arrow-right text-zinc-600 text-xs"/>
                  <div className="flex items-center gap-1 bg-zinc-800 rounded-lg px-2 py-1">
                    <i className="ti ti-calendar-due text-gold-500 text-xs"/>
                    <span className="text-zinc-300">{task.due_date || 'No end'}</span>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wide block mb-1">Start date</label>
                      <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-gold-500"/>
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wide block mb-1">End date</label>
                      <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-gold-500"/>
                    </div>
                  </div>
                  <button onClick={handleSaveDates}
                    className="w-full bg-gold-500 hover:bg-gold-400 text-black text-xs font-semibold rounded-lg py-1.5 transition-colors">
                    Save dates & sync timeline
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center py-1.5 border-b border-zinc-800">
              <span className="text-zinc-500">Status</span>
              <select defaultValue={task.status} onChange={e=>handleStatusChange(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white font-sans outline-none focus:border-gold-500 cursor-pointer">
                {COLS.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <AssigneeRow task={task} projectId={projectId} refetch={refetch}/>
          </div>
        </div>

        {task.dependency && task.dependency.status!=='complete' && (
          <div className="bg-amber-950/30 border border-amber-900/50 rounded-xl p-3 text-xs text-amber-400 flex items-start gap-2">
            <i className="ti ti-lock mt-0.5 flex-shrink-0 text-base"/>
            <span>This task is locked until <strong>{task.dependency.title}</strong> is marked complete.</span>
          </div>
        )}

        {/* Task Relations */}
        <div className="border-t border-zinc-800 pt-4">
          <TaskRelationsPanel task={task} tasks={tasks} projectId={projectId} refetch={refetch}/>
        </div>

        {/* Subtasks */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-2">Subtasks ({done}/{checks.length})</p>
          {checks.length>0 && <ProgressBar value={checks.length?(done/checks.length)*100:0} className="mb-3"/>}
          {checks.map(c=>(
            <div key={c.id} className="py-2 border-b border-zinc-800 last:border-0 group">
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={c.is_done} onChange={e=>handleToggle(c.id,e.target.checked)}
                  className="accent-gold-500 cursor-pointer w-3.5 h-3.5 flex-shrink-0"/>
                <span className={`text-xs flex-1 ${c.is_done?'line-through text-zinc-600':'text-zinc-300'}`}>{c.title}</span>
                <button onClick={()=>handleDeleteCheck(c.id)} className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all">
                  <i className="ti ti-x text-xs"/>
                </button>
              </div>
              <div className="ml-5"><SubtaskDateRow item={c} onUpdate={refetch}/></div>
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <input value={newCheckText} onChange={e=>setNewCheckText(e.target.value)}
              onKeyDown={e=>e.key==='Enter'&&handleAddCheck()}
              placeholder="Add subtask…"
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-gold-500 placeholder:text-zinc-600"/>
            <Button variant="primary" size="sm" onClick={handleAddCheck} disabled={addingCheck}><i className="ti ti-plus"/></Button>
          </div>
        </div>

        {/* Comments */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-3">Comments & audit trail</p>
          <div className="space-y-3">
            {comments.length===0 && <p className="text-xs text-zinc-600 text-center py-2">No comments yet</p>}
            {comments.map(c=>(
              <div key={c.id} className="flex gap-2.5 group">
                <Avatar initials={c.author?.initials||'?'} color={c.author?.avatar_color||'#c17f24'} size={24}/>
                <div className="flex-1 bg-zinc-800 rounded-[0_10px_10px_10px] p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[11px] font-semibold text-gold-400">{c.author?.full_name}</p>
                    <button onClick={()=>handleDeleteComment(c.id)} className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 text-xs transition-all"><i className="ti ti-trash"/></button>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{c.body}</p>
                  <p className="text-[10px] text-zinc-600 mt-1.5">{new Date(c.created_at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-3">
            <input value={commentText} onChange={e=>setCommentText(e.target.value)}
              onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&handleComment()}
              placeholder="Add comment… (Enter to send)"
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-gold-500 placeholder:text-zinc-600"/>
            <Button variant="primary" size="sm" onClick={handleComment} disabled={posting}><i className="ti ti-send"/></Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function NewTaskModal({ open, onClose, projectId, defaultStatus, tasks, refetch }) {
  const { user } = useAuth()
  const { members } = useTeam(projectId)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    title:'', phase:'Structural', priority:'Medium', status:defaultStatus||'todo',
    start_date:'', due_date:'', cost_estimate:'', vendor:'',
    depends_on:'', assignee_id:'', checks:''
  })
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  async function handleSubmit() {
    if (!form.title.trim()) return showToast('Task title required','error')
    setLoading(true)
    try {
      const checks = form.checks.split(',').map(s=>s.trim()).filter(Boolean)
      await createTask({
        project_id:projectId, title:form.title, phase:form.phase,
        priority:form.priority, status:form.status,
        start_date: form.start_date || null,
        due_date: form.due_date || null,
        cost_estimate:form.cost_estimate,
        vendor:form.vendor, depends_on:form.depends_on||null,
        assignee_id: form.assignee_id || null,
        gantt_start: form.start_date ? new Date(form.start_date).getMonth() : 0,
        gantt_end:   form.due_date   ? new Date(form.due_date).getMonth()   : 2,
        position:0,
      }, checks, user.id)
      showToast('✓ Task created','success')
      onClose(); refetch()
      setForm({title:'',phase:'Structural',priority:'Medium',status:'todo',start_date:'',due_date:'',cost_estimate:'',vendor:'',depends_on:'',assignee_id:'',checks:''})
    } catch(e) { showToast(e.message,'error') }
    finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title="New task">
      <div className="space-y-4">
        <Input label="Task title" placeholder="e.g. RCC slab pour — Level 2" value={form.title} onChange={e=>set('title',e.target.value)}/>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Phase" value={form.phase} onChange={e=>set('phase',e.target.value)}>
            {['Structural','Design','Finishing','MEP','Envelope','Admin'].map(p=><option key={p}>{p}</option>)}
          </Select>
          <Select label="Priority" value={form.priority} onChange={e=>set('priority',e.target.value)}>
            {['High','Medium','Low'].map(p=><option key={p}>{p}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Status" value={form.status} onChange={e=>set('status',e.target.value)}>
            {COLS.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
          <div/>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wide mb-2">Task date range</p>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start date" type="date" value={form.start_date} onChange={e=>set('start_date',e.target.value)}/>
            <Input label="End date" type="date" value={form.due_date} onChange={e=>set('due_date',e.target.value)}/>
          </div>
          {form.start_date && form.due_date && (
            <p className="text-[10px] text-zinc-600 mt-1.5 flex items-center gap-1">
              <i className="ti ti-calendar-check text-gold-500"/>
              {Math.ceil((new Date(form.due_date)-new Date(form.start_date))/(1000*60*60*24))} days duration
            </p>
          )}
        </div>
        <Select label="Assignee" value={form.assignee_id} onChange={e=>set('assignee_id',e.target.value)}>
          <option value="">Unassigned</option>
          {members.filter(m=>m.profile).map(m=>(
            <option key={m.profile.id} value={m.profile.id}>{m.profile.full_name} ({(m.role||'').replace(/_/g,' ')})</option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Cost estimate" placeholder="e.g. ₹8.2L" value={form.cost_estimate} onChange={e=>set('cost_estimate',e.target.value)}/>
          <Input label="Vendor" placeholder="Vendor or In-house" value={form.vendor} onChange={e=>set('vendor',e.target.value)}/>
        </div>
        <Select label="Depends on (optional)" value={form.depends_on} onChange={e=>set('depends_on',e.target.value)}>
          <option value="">None</option>
          {tasks.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
        </Select>
        <Input label="Subtasks (comma separated)" placeholder="e.g. Shuttering, Steel reinforcement, Pour, Cure 28 days" value={form.checks} onChange={e=>set('checks',e.target.value)}/>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={loading}>{loading?'Creating…':'Create task'}</Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Board({ showNewTask, onNewTaskClose }) {
  const { currentProject, isParentView, allProjectIds, subProjects } = useProject()
  const { tasks, loading, refetch } = useTasks()
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [newTaskStatus, setNewTaskStatus]   = useState('todo')
  const [showModal, setShowModal]           = useState(false)
  // When in parent view, new tasks go to the first sub-project by default
  const [newTaskProjectId, setNewTaskProjectId] = useState(null)

  if (!currentProject) return <div className="p-6"><Empty icon="layout-kanban" title="Select a project" subtitle="Choose or create a project from the sidebar"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  // The project id to use when creating a new task
  const createProjectId = newTaskProjectId || (isParentView ? (subProjects[0]?.id || currentProject.id) : currentProject.id)

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex-1 p-3 sm:p-5 overflow-x-auto">
        {isParentView && (
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="text-[10px] uppercase tracking-widest text-zinc-600 font-semibold">Showing all sub-projects</span>
            {subProjects.map(s => (
              <span key={s.id} className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full inline-block flex-shrink-0" style={{background:s.color}}/>
                {s.name}
              </span>
            ))}
          </div>
        )}
        <div className="flex gap-3 pb-4" style={{minWidth:'max-content', height:'calc(100vh - 105px)'}}>
          {COLS.map(col=>{
            const colTasks = tasks.filter(t=>t.status===col.id)
            return (
              <div key={col.id} className="w-56 sm:w-64 flex flex-col flex-shrink-0">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{background:col.color}}/>
                  <span className="text-xs font-semibold text-zinc-300">{col.label}</span>
                  <span className="ml-auto text-[10px] bg-zinc-800 text-zinc-500 border border-zinc-700 rounded-full px-2 py-0.5">{colTasks.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto pr-0.5">
                  {colTasks.map(task=><TaskCard key={task.id} task={task} onClick={t=>setSelectedTaskId(t.id)}/>)}
                </div>
                {!isParentView && (
                  <button onClick={()=>{setNewTaskStatus(col.id);setShowModal(true)}}
                    className="mt-2 w-full flex items-center justify-center gap-1.5 py-2 text-xs text-zinc-600 border border-dashed border-zinc-800 rounded-xl hover:border-gold-500/50 hover:text-gold-400 transition-all">
                    <i className="ti ti-plus text-xs"/> Add task
                  </button>
                )}
                {isParentView && (
                  <div className="mt-2 relative group">
                    <button className="w-full flex items-center justify-center gap-1.5 py-2 text-xs text-zinc-600 border border-dashed border-zinc-800 rounded-xl hover:border-gold-500/50 hover:text-gold-400 transition-all">
                      <i className="ti ti-plus text-xs"/> Add task to…
                    </button>
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-zinc-800 border border-zinc-700 rounded-xl overflow-hidden z-10 hidden group-hover:block shadow-xl">
                      {subProjects.map(s => (
                        <button key={s.id} onClick={()=>{setNewTaskProjectId(s.id);setNewTaskStatus(col.id);setShowModal(true)}}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-700 transition-colors text-left">
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{background:s.color}}/>
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {selectedTaskId && (
        <DetailPanel taskId={selectedTaskId} tasks={tasks} onClose={()=>setSelectedTaskId(null)}
          projectId={tasks.find(t=>t.id===selectedTaskId)?.project_id || currentProject.id}
          refetch={refetch}/>
      )}

      <NewTaskModal
        open={showModal||showNewTask}
        onClose={()=>{setShowModal(false);onNewTaskClose?.();setNewTaskProjectId(null)}}
        projectId={createProjectId}
        defaultStatus={newTaskStatus}
        tasks={tasks}
        refetch={refetch}
      />
    </div>
  )
}
