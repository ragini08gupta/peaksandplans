import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { useComments, createTask, updateTask, deleteTask, toggleCheck, addChecklistItem, deleteChecklistItem, postComment, deleteComment } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Avatar, PriorityBadge, ProgressBar, Modal, Input, Select, Textarea, Button, Spinner, Empty, showToast } from '../ui'

const COLS = [
  {id:'todo',       label:'To Do',       color:'#555'},
  {id:'inprogress', label:'In Progress', color:'#c17f24'},
  {id:'blocked',    label:'Blocked',     color:'#e74c3c'},
  {id:'complete',   label:'Complete',    color:'#2ecc71'},
]

// ── Task Card ─────────────────────────────────────────────────────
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
      <p className="text-sm font-medium text-white mb-2 leading-snug">{task.title}</p>
      <div className="flex flex-wrap gap-1 mb-2">
        <PriorityBadge priority={task.priority}/>
        {task.phase && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gold-500/10 text-gold-400 border border-gold-500/20">{task.phase}</span>}
      </div>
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
        {task.due_date && <span className="text-[10px] text-zinc-600"><i className="ti ti-calendar text-xs mr-0.5"/>{task.due_date}</span>}
      </div>
    </div>
  )
}

// ── Detail Panel ──────────────────────────────────────────────────
// FIX: receives refetch as a prop instead of calling useTasks again (which caused duplicate channels + infinite loops)
function DetailPanel({ taskId, tasks, onClose, projectId, refetch }) {
  const { user } = useAuth()
  const task = tasks.find(t=>t.id===taskId)
  const { comments, refetch:refetchComments } = useComments(taskId)
  const [commentText, setCommentText] = useState('')
  const [posting, setPosting]         = useState(false)
  const [newCheckText, setNewCheckText] = useState('')
  const [addingCheck, setAddingCheck]   = useState(false)

  if (!task) return null
  const checks = task.checklist_items||[]
  const done   = checks.filter(c=>c.is_done).length

  async function handleToggle(itemId, isDone) {
    await toggleCheck(itemId, isDone, user.id)
    refetch()
  }

  async function handleStatusChange(status) {
    if (task.dependency && task.dependency.status!=='complete' && status==='complete') {
      return showToast('Cannot complete — dependency task not yet done', 'error')
    }
    await updateTask(task.id, {status}, projectId, user.id)
    refetch()
  }

  async function handleComment() {
    if (!commentText.trim()) return
    setPosting(true)
    try { await postComment(task.id, commentText, user.id); setCommentText(''); refetchComments() }
    catch(e) { showToast(e.message,'error') }
    finally { setPosting(false) }
  }

  async function handleDeleteComment(id) {
    await deleteComment(id); refetchComments()
  }

  async function handleAddCheck() {
    if (!newCheckText.trim()) return
    setAddingCheck(true)
    try { await addChecklistItem(task.id, newCheckText); setNewCheckText(''); refetch() }
    catch(e) { showToast(e.message,'error') }
    finally { setAddingCheck(false) }
  }

  async function handleDeleteCheck(id) {
    await deleteChecklistItem(id); refetch()
  }

  async function handleDelete() {
    if (!confirm('Delete this task permanently?')) return
    await deleteTask(task.id)
    onClose(); refetch()
    showToast('Task deleted')
  }

  return (
    <div className="fixed right-0 top-0 bottom-0 w-[420px] bg-zinc-900 border-l border-zinc-800 z-40 flex flex-col slide-in">
      <div className="flex items-center gap-3 p-4 border-b border-zinc-800">
        <i className="ti ti-subtask text-gold-500 text-base"/>
        <p className="flex-1 text-sm font-medium text-white truncate">{task.title}</p>
        <button onClick={handleDelete} className="text-zinc-600 hover:text-red-400 transition-colors mr-1"><i className="ti ti-trash text-sm"/></button>
        <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors"><i className="ti ti-x"/></button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Details */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-3">Details</p>
          <div className="space-y-2 text-xs">
            {[
              {label:'Phase', value:task.phase||'—'},
              {label:'Priority', value:<PriorityBadge priority={task.priority}/>},
              {label:'Due date', value:task.due_date||'—'},
              {label:'Cost estimate', value:task.cost_estimate||'—'},
              {label:'Vendor', value:task.vendor||'—'},
            ].map(r=>(
              <div key={r.label} className="flex justify-between items-center py-1.5 border-b border-zinc-800">
                <span className="text-zinc-500">{r.label}</span>
                <span className="font-medium text-white">{r.value}</span>
              </div>
            ))}
            <div className="flex justify-between items-center py-1.5">
              <span className="text-zinc-500">Status</span>
              <select defaultValue={task.status} onChange={e=>handleStatusChange(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white font-sans outline-none focus:border-gold-500 cursor-pointer">
                {COLS.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Dependency warning */}
        {task.dependency && task.dependency.status!=='complete' && (
          <div className="bg-amber-950/30 border border-amber-900/50 rounded-xl p-3 text-xs text-amber-400 flex items-start gap-2">
            <i className="ti ti-lock mt-0.5 flex-shrink-0 text-base"/>
            <span>This task is locked until <strong>{task.dependency.title}</strong> is marked complete.</span>
          </div>
        )}

        {/* Checklist */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-2">Checklist ({done}/{checks.length})</p>
          {checks.length>0 && <ProgressBar value={checks.length?(done/checks.length)*100:0} className="mb-3"/>}
          {checks.map(c=>(
            <div key={c.id} className="flex items-center gap-2 py-2 border-b border-zinc-800 last:border-0 group">
              <input type="checkbox" checked={c.is_done} onChange={e=>handleToggle(c.id,e.target.checked)}
                className="accent-gold-500 cursor-pointer w-3.5 h-3.5 flex-shrink-0"/>
              <span className={`text-xs flex-1 ${c.is_done?'line-through text-zinc-600':'text-zinc-300'}`}>{c.title}</span>
              <button onClick={()=>handleDeleteCheck(c.id)} className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all">
                <i className="ti ti-x text-xs"/>
              </button>
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <input value={newCheckText} onChange={e=>setNewCheckText(e.target.value)}
              onKeyDown={e=>e.key==='Enter'&&handleAddCheck()}
              placeholder="Add checklist item…"
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-gold-500 placeholder:text-zinc-600"/>
            <Button variant="primary" size="sm" onClick={handleAddCheck} disabled={addingCheck}>
              <i className="ti ti-plus"/>
            </Button>
          </div>
        </div>

        {/* Comments */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 mb-3">Comments & audit trail</p>
          <div className="space-y-3">
            {comments.length===0 && <p className="text-xs text-zinc-600 text-center py-2">No comments yet — start the conversation</p>}
            {comments.map(c=>(
              <div key={c.id} className="flex gap-2.5 group">
                <Avatar initials={c.author?.initials||'?'} color={c.author?.avatar_color||'#c17f24'} size={24}/>
                <div className="flex-1 bg-zinc-800 rounded-[0_10px_10px_10px] p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[11px] font-semibold text-gold-400">{c.author?.full_name}</p>
                    <button onClick={()=>handleDeleteComment(c.id)} className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 text-xs transition-all">
                      <i className="ti ti-trash"/>
                    </button>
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
              placeholder="Add comment or site note… (Enter to send)"
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-gold-500 placeholder:text-zinc-600"/>
            <Button variant="primary" size="sm" onClick={handleComment} disabled={posting}>
              <i className="ti ti-send"/>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── New Task Modal ─────────────────────────────────────────────────
function NewTaskModal({ open, onClose, projectId, defaultStatus, tasks, refetch }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ title:'', phase:'Structural', priority:'Medium', status:defaultStatus||'todo', due_date:'', cost_estimate:'', vendor:'', depends_on:'', checks:'' })
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  async function handleSubmit() {
    if (!form.title.trim()) return showToast('Task title required','error')
    setLoading(true)
    try {
      const checks = form.checks.split(',').map(s=>s.trim()).filter(Boolean)
      await createTask({
        project_id:projectId, title:form.title, phase:form.phase,
        priority:form.priority, status:form.status,
        due_date:form.due_date||null, cost_estimate:form.cost_estimate,
        vendor:form.vendor, depends_on:form.depends_on||null,
        gantt_start:0, gantt_end:2, position:0,
      }, checks, user.id)
      showToast('✓ Task created','success')
      onClose(); refetch()
      setForm({title:'',phase:'Structural',priority:'Medium',status:'todo',due_date:'',cost_estimate:'',vendor:'',depends_on:'',checks:''})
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
          <Input label="Due date" type="date" value={form.due_date} onChange={e=>set('due_date',e.target.value)}/>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Cost estimate" placeholder="e.g. ₹8.2L" value={form.cost_estimate} onChange={e=>set('cost_estimate',e.target.value)}/>
          <Input label="Vendor" placeholder="Vendor or In-house" value={form.vendor} onChange={e=>set('vendor',e.target.value)}/>
        </div>
        <Select label="Depends on (optional)" value={form.depends_on} onChange={e=>set('depends_on',e.target.value)}>
          <option value="">None</option>
          {tasks.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
        </Select>
        <Input label="Checklist items (comma separated)" placeholder="e.g. Shuttering, Steel reinforcement, Pour, Cure 28 days" value={form.checks} onChange={e=>set('checks',e.target.value)}/>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={loading}>{loading?'Creating…':'Create task'}</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Board ─────────────────────────────────────────────────────────
export default function Board({ showNewTask, onNewTaskClose }) {
  const { currentProject } = useProject()
  const { tasks, loading, refetch } = useTasks()
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [newTaskStatus, setNewTaskStatus]   = useState('todo')
  const [showModal, setShowModal]           = useState(false)

  if (!currentProject) return <div className="p-6"><Empty icon="layout-kanban" title="Select a project" subtitle="Choose or create a project from the sidebar"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex-1 p-5 overflow-x-auto">
        <div className="flex gap-4" style={{minWidth:'max-content', height:'calc(100vh - 105px)'}}>
          {COLS.map(col=>{
            const colTasks = tasks.filter(t=>t.status===col.id)
            return (
              <div key={col.id} className="w-64 flex flex-col flex-shrink-0">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{background:col.color}}/>
                  <span className="text-xs font-semibold text-zinc-300">{col.label}</span>
                  <span className="ml-auto text-[10px] bg-zinc-800 text-zinc-500 border border-zinc-700 rounded-full px-2 py-0.5">{colTasks.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto pr-0.5">
                  {colTasks.map(task=><TaskCard key={task.id} task={task} onClick={t=>setSelectedTaskId(t.id)}/>)}
                </div>
                <button onClick={()=>{setNewTaskStatus(col.id);setShowModal(true)}}
                  className="mt-2 w-full flex items-center justify-center gap-1.5 py-2 text-xs text-zinc-600 border border-dashed border-zinc-800 rounded-xl hover:border-gold-500/50 hover:text-gold-400 transition-all">
                  <i className="ti ti-plus text-xs"/> Add task
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* FIX: pass refetch as prop — no second useTasks call inside DetailPanel */}
      {selectedTaskId && (
        <DetailPanel
          taskId={selectedTaskId}
          tasks={tasks}
          onClose={()=>setSelectedTaskId(null)}
          projectId={currentProject.id}
          refetch={refetch}
        />
      )}

      <NewTaskModal
        open={showModal||showNewTask}
        onClose={()=>{setShowModal(false);onNewTaskClose?.()}}
        projectId={currentProject.id}
        defaultStatus={newTaskStatus}
        tasks={tasks}
        refetch={refetch}
      />
    </div>
  )
}
