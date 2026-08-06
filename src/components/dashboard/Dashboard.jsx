import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { useActivity, useMaterials, useSubProjectsSummary } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Avatar, ProgressBar, Spinner, Empty, Modal, StatusBadge, PriorityBadge, MatStatusBadge } from '../ui'
import { formatDistanceToNow } from 'date-fns'

// ── Mini SVG Donut Chart ──────────────────────────────────────────
function DonutChart({ segments, size = 80, stroke = 14 }) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  let offset = 0
  const total = segments.reduce((s, x) => s + x.value, 0)
  if (total === 0) return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#27272a" strokeWidth={stroke}/>
    </svg>
  )
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{transform:'rotate(-90deg)'}}>
      {segments.map((seg, i) => {
        const pct = seg.value / total
        const dash = pct * circ
        const el = (
          <circle key={i} cx={size/2} cy={size/2} r={r}
            fill="none" stroke={seg.color} strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ - dash}`}
            strokeDashoffset={-offset * circ}
            strokeLinecap="butt"/>
        )
        offset += pct
        return el
      })}
    </svg>
  )
}

// ── Horizontal Bar Chart ──────────────────────────────────────────
function HBar({ label, value, max, color }) {
  const pct = max ? Math.round((value / max) * 100) : 0
  return (
    <div className="mb-2.5">
      <div className="flex justify-between text-xs mb-1">
        <span className="text-zinc-400 font-medium">{label}</span>
        <span className="text-zinc-500">{value} task{value !== 1 ? 's' : ''}</span>
      </div>
      <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

// ── Phase Progress Bar (with percentage) ─────────────────────────
function PhaseProgressBar({ phase, done, total, color }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="mb-3">
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-zinc-300 font-medium">{phase}</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-zinc-600">{done}/{total}</span>
          <span className="text-xs font-bold" style={{ color: pct >= 100 ? '#2ecc71' : pct >= 50 ? '#c17f24' : '#e74c3c' }}>
            {pct}%
          </span>
        </div>
      </div>
      <div className="h-3 bg-zinc-800 rounded-full overflow-hidden relative">
        <div
          className="h-full rounded-full transition-all duration-700 relative"
          style={{
            width: `${pct}%`,
            background: pct >= 100 ? '#2ecc71' : color || '#c17f24',
          }}
        >
          {pct >= 20 && (
            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[8px] font-bold text-black/70">
              {pct}%
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Subtask Visualization (for filter card) ───────────────────────
function SubtaskVisualization({ task }) {
  const checks = task.checklist_items || []
  const done = checks.filter(c => c.is_done).length
  const total = checks.length
  const pct = total ? Math.round((done / total) * 100) : 0

  if (total === 0) return (
    <div className="py-2 px-3 bg-zinc-900 rounded-xl border border-zinc-800">
      <div className="flex justify-between items-center mb-1">
        <p className="text-xs font-medium text-white truncate flex-1 mr-2">{task.title}</p>
        <span className="text-[10px] text-zinc-600 flex-shrink-0">No subtasks</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500">{task.phase}</span>
        <span className={`text-[9px] px-1.5 py-0.5 rounded ${
          task.status === 'complete' ? 'bg-green-900/30 text-green-400' :
          task.status === 'inprogress' ? 'bg-gold-500/10 text-gold-400' :
          task.status === 'blocked' ? 'bg-red-900/30 text-red-400' :
          'bg-zinc-800 text-zinc-500'
        }`}>{task.status === 'inprogress' ? 'In Progress' : task.status === 'todo' ? 'To Do' : task.status.charAt(0).toUpperCase() + task.status.slice(1)}</span>
      </div>
    </div>
  )

  return (
    <div className="py-2.5 px-3 bg-zinc-900 rounded-xl border border-zinc-800">
      {/* Task header */}
      <div className="flex justify-between items-start mb-2">
        <div className="flex-1 min-w-0 mr-2">
          <p className="text-xs font-medium text-white truncate">{task.title}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500">{task.phase}</span>
            <span className={`text-[9px] px-1.5 py-0.5 rounded ${
              task.status === 'complete' ? 'bg-green-900/30 text-green-400' :
              task.status === 'inprogress' ? 'bg-gold-500/10 text-gold-400' :
              task.status === 'blocked' ? 'bg-red-900/30 text-red-400' :
              'bg-zinc-800 text-zinc-500'
            }`}>{task.status === 'inprogress' ? 'In Progress' : task.status === 'todo' ? 'To Do' : task.status.charAt(0).toUpperCase() + task.status.slice(1)}</span>
          </div>
        </div>
        {/* Circular mini-donut */}
        <div className="relative flex-shrink-0">
          <svg width="36" height="36" viewBox="0 0 36 36" style={{transform:'rotate(-90deg)'}}>
            <circle cx="18" cy="18" r="14" fill="none" stroke="#27272a" strokeWidth="5"/>
            <circle cx="18" cy="18" r="14" fill="none"
              stroke={pct >= 100 ? '#2ecc71' : pct >= 50 ? '#c17f24' : '#e74c3c'}
              strokeWidth="5"
              strokeDasharray={`${(pct/100)*88} 88`}
              strokeLinecap="round"/>
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[8px] font-bold text-white">{pct}%</span>
          </div>
        </div>
      </div>

      {/* Subtask grid */}
      <div className="grid gap-1" style={{gridTemplateColumns:`repeat(${Math.min(total, 8)}, minmax(0, 1fr))`}}>
        {checks.map((c, idx) => (
          <div key={c.id} title={c.title}
            className={`h-5 rounded transition-all cursor-default relative group ${c.is_done ? 'bg-gold-500' : 'bg-zinc-700'}`}>
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 border border-zinc-700 rounded-lg text-[9px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
              {c.title || `Subtask ${idx+1}`}
              {(c.start_date || c.end_date) && (
                <span className="block text-zinc-400">{c.start_date||'?'} → {c.end_date||'?'}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Progress summary */}
      <div className="flex items-center justify-between mt-2">
        <div className="flex items-center gap-3 text-[10px] text-zinc-500">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-gold-500 inline-block"/>
            {done} done
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-zinc-700 inline-block"/>
            {total - done} pending
          </span>
        </div>
        <span className="text-[10px] font-bold" style={{
          color: pct >= 100 ? '#2ecc71' : pct >= 50 ? '#c17f24' : '#e74c3c'
        }}>{done}/{total} subtasks</span>
      </div>
    </div>
  )
}

// ── Phase + Task Filter Card ──────────────────────────────────────
const PHASE_COLORS = {
  Structural: '#c17f24', Design: '#3b82f6', Finishing: '#8b5cf6',
  MEP: '#e74c3c', Envelope: '#2ecc71', Admin: '#6b7280'
}

function FilterCard({ tasks }) {
  const PHASES = ['All', 'Structural', 'Design', 'Finishing', 'MEP', 'Envelope', 'Admin']
  const [selectedPhase, setSelectedPhase] = useState('All')
  const [selectedTask, setSelectedTask]   = useState('all')

  const phaseTasks = selectedPhase === 'All'
    ? tasks
    : tasks.filter(t => t.phase === selectedPhase)

  const taskOptions = phaseTasks

  const displayTasks = selectedTask === 'all'
    ? phaseTasks
    : phaseTasks.filter(t => t.id === selectedTask)

  // Phase summary stats
  const totalSubs  = displayTasks.reduce((s, t) => s + (t.checklist_items?.length || 0), 0)
  const doneSubs   = displayTasks.reduce((s, t) => s + (t.checklist_items?.filter(c => c.is_done).length || 0), 0)
  const overallPct = totalSubs ? Math.round((doneSubs / totalSubs) * 100) : 0

  return (
    <Card className="p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-display text-sm font-medium text-white">Subtask progress</h3>
          <p className="text-[10px] text-zinc-600 mt-0.5">Filter by phase & task to see subtask completion</p>
        </div>
        {totalSubs > 0 && (
          <div className="text-right">
            <p className="text-xl font-bold" style={{
              color: overallPct >= 100 ? '#2ecc71' : overallPct >= 50 ? '#c17f24' : '#e74c3c'
            }}>{overallPct}%</p>
            <p className="text-[10px] text-zinc-600">{doneSubs}/{totalSubs} subtasks</p>
          </div>
        )}
      </div>

      {/* Phase filter pills */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {PHASES.filter(ph => ph === 'All' || tasks.some(t => t.phase === ph)).map(ph => (
          <button key={ph} onClick={() => { setSelectedPhase(ph); setSelectedTask('all') }}
            className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${
              selectedPhase === ph
                ? 'border-transparent text-black'
                : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
            }`}
            style={selectedPhase === ph ? {
              background: ph === 'All' ? '#c17f24' : (PHASE_COLORS[ph] || '#c17f24')
            } : {}}
          >
            {ph}
            {ph !== 'All' && (
              <span className="ml-1 opacity-60">
                {tasks.filter(t => t.phase === ph).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Task filter dropdown */}
      {phaseTasks.length > 0 && (
        <div className="mb-4">
          <select value={selectedTask} onChange={e => setSelectedTask(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-gold-500 cursor-pointer">
            <option value="all">All tasks in {selectedPhase === 'All' ? 'project' : selectedPhase} ({phaseTasks.length})</option>
            {taskOptions.map(t => {
              const subs = t.checklist_items || []
              const d = subs.filter(c => c.is_done).length
              return (
                <option key={t.id} value={t.id}>
                  {t.title} — {d}/{subs.length} subtasks
                </option>
              )
            })}
          </select>
        </div>
      )}

      {/* Visualizations */}
      {displayTasks.length === 0 ? (
        <p className="text-xs text-zinc-600 text-center py-6">No tasks in this phase yet</p>
      ) : (
        <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5">
          {displayTasks.map(task => (
            <SubtaskVisualization key={task.id} task={task}/>
          ))}
        </div>
      )}

      {/* Overall progress bar */}
      {totalSubs > 0 && (
        <div className="mt-3 pt-3 border-t border-zinc-800">
          <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
            <span>Overall subtask completion</span>
            <span className="font-bold" style={{
              color: overallPct >= 100 ? '#2ecc71' : overallPct >= 50 ? '#c17f24' : '#e74c3c'
            }}>{overallPct}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${overallPct}%`,
                background: overallPct >= 100 ? '#2ecc71' : overallPct >= 50 ? '#c17f24' : '#e74c3c'
              }}/>
          </div>
        </div>
      )}
    </Card>
  )
}

// ── Sub-projects Rollup ────────────────────────────────────────────
function SubProjectStatus({ status }) {
  const s = {
    active:    'bg-gold-500/10 text-gold-400 border-gold-500/30',
    onhold:    'bg-amber-950/50 text-amber-400 border-amber-900/50',
    completed: 'bg-green-950 text-green-400 border-green-800',
  }
  return (
    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border capitalize ${s[status] || 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
      {status || 'active'}
    </span>
  )
}

function SubProjectRow({ sp, onOpen }) {
  return (
    <div
      onClick={onOpen}
      className="p-3 bg-zinc-900 rounded-xl border border-zinc-800 hover:border-gold-500/50 transition-all cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sp.color }}/>
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{sp.name}</p>
            {sp.location && <p className="text-[10px] text-zinc-600 truncate">{sp.location}</p>}
          </div>
        </div>
        <SubProjectStatus status={sp.status}/>
      </div>

      {sp.taskTotal === 0 ? (
        <p className="text-[10px] text-zinc-600">No tasks yet</p>
      ) : (
        <>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-zinc-500">{sp.complete}/{sp.taskTotal} tasks complete</span>
            <span className="text-xs font-bold" style={{ color: sp.pct >= 100 ? '#2ecc71' : sp.pct >= 50 ? '#c17f24' : '#e74c3c' }}>
              {sp.pct}%
            </span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden mb-2.5">
            <div className="h-full rounded-full transition-all duration-500"
              style={{ width: `${sp.pct}%`, background: sp.pct >= 100 ? '#2ecc71' : '#c17f24' }}/>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-500">
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-gold-500 inline-block"/>{sp.inprogress} in progress</span>
            {sp.blocked > 0 && <span className="flex items-center gap-1 text-red-400"><span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block"/>{sp.blocked} blocked</span>}
            {sp.overdue > 0 && <span className="flex items-center gap-1 text-amber-400"><span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block"/>{sp.overdue} overdue</span>}
            {sp.subtaskTotal > 0 && <span>{sp.subtaskDone}/{sp.subtaskTotal} subtasks</span>}
          </div>
        </>
      )}
    </div>
  )
}

function SubProjectsCard({ subProjects, currentProject, setCurrentProject }) {
  if (!subProjects.length) return null

  function openSubProject(sp) {
    setCurrentProject({
      ...sp,
      myRole: currentProject.myRole,
      canViewFinancials: currentProject.canViewFinancials,
      canManageTasks: currentProject.canManageTasks,
    })
  }

  const totalTasks    = subProjects.reduce((s, sp) => s + sp.taskTotal, 0)
  const completeTasks = subProjects.reduce((s, sp) => s + sp.complete, 0)
  const overallPct    = totalTasks ? Math.round((completeTasks / totalTasks) * 100) : 0
  const totalBlocked  = subProjects.reduce((s, sp) => s + sp.blocked, 0)
  const totalOverdue  = subProjects.reduce((s, sp) => s + sp.overdue, 0)

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-display text-sm font-medium text-white">Sub-projects</h3>
          <p className="text-[10px] text-zinc-600 mt-0.5">
            {subProjects.length} sub-project{subProjects.length !== 1 ? 's' : ''} · click one to open it
          </p>
        </div>
        {totalTasks > 0 && (
          <div className="text-right">
            <p className="text-xl font-bold" style={{
              color: overallPct >= 100 ? '#2ecc71' : overallPct >= 50 ? '#c17f24' : '#e74c3c'
            }}>{overallPct}%</p>
            <p className="text-[10px] text-zinc-600">{completeTasks}/{totalTasks} tasks combined</p>
          </div>
        )}
      </div>

      {/* Combined progress bar */}
      {totalTasks > 0 && (
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden mb-4">
          <div className="h-full rounded-full transition-all duration-700"
            style={{ width: `${overallPct}%`, background: overallPct >= 100 ? '#2ecc71' : overallPct >= 50 ? '#c17f24' : '#e74c3c' }}/>
        </div>
      )}

      {/* Roll-up warnings */}
      {(totalBlocked > 0 || totalOverdue > 0) && (
        <div className="flex flex-wrap gap-3 mb-4 text-[10px]">
          {totalBlocked > 0 && <span className="text-red-400 flex items-center gap-1"><i className="ti ti-alert-triangle text-xs"/>{totalBlocked} blocked across sub-projects</span>}
          {totalOverdue > 0 && <span className="text-amber-400 flex items-center gap-1"><i className="ti ti-clock-exclamation text-xs"/>{totalOverdue} overdue across sub-projects</span>}
        </div>
      )}

      {/* Per sub-project cards */}
      <div className="grid grid-cols-2 gap-2.5">
        {subProjects.map(sp => (
          <SubProjectRow key={sp.id} sp={sp} onOpen={() => openSubProject(sp)}/>
        ))}
      </div>
    </Card>
  )
}

// ── KPI Drilldown Modal ─────────────────────────────────────────────
function KPITaskRow({ task }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-zinc-800 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-white truncate">{task.title}</p>
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500">{task.phase}</span>
          <span className="text-[10px] text-zinc-600">{task.assignee?.full_name || 'Unassigned'}</span>
          {task.due_date && <span className="text-[10px] text-zinc-600">· Due {task.due_date}</span>}
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <PriorityBadge priority={task.priority}/>
        <StatusBadge status={task.status}/>
      </div>
    </div>
  )
}

function KPIMaterialRow({ m }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-zinc-800 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-white truncate">{m.name}</p>
        <div className="flex items-center gap-1.5 mt-1">
          {m.category && <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500">{m.category}</span>}
          {m.expected_date && <span className="text-[10px] text-zinc-600">Expected {m.expected_date}</span>}
        </div>
      </div>
      <MatStatusBadge status={m.status}/>
    </div>
  )
}

function KPIDetailModal({ kpi, onClose }) {
  if (!kpi) return null
  const isMaterials = kpi.key === 'delayed'
  return (
    <Modal open={!!kpi} onClose={onClose} title={kpi.title} width="max-w-xl">
      {kpi.items.length === 0 ? (
        <p className="text-xs text-zinc-600 text-center py-6">{kpi.emptyText}</p>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto pr-0.5">
          {isMaterials
            ? kpi.items.map(m => <KPIMaterialRow key={m.id} m={m}/>)
            : kpi.items.map(t => <KPITaskRow key={t.id} task={t}/>)
          }
        </div>
      )}
    </Modal>
  )
}

// ── Dashboard ─────────────────────────────────────────────────────
export default function Dashboard() {
  const { currentProject, setCurrentProject } = useProject()
  const { profile }               = useAuth()
  const { tasks, loading: tLoad } = useTasks()
  const { items: activity }       = useActivity(currentProject?.id)
  const { materials }             = useMaterials(currentProject?.id)
  const { subProjects }           = useSubProjectsSummary(currentProject?.id)
  const [activeKPI, setActiveKPI] = useState(null)

  if (!currentProject) return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="font-display text-2xl font-medium text-white">Welcome back{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''} 👋</h2>
        <p className="text-zinc-500 text-sm mt-1">Create or select a project from the sidebar to get started.</p>
      </div>
      <Empty icon="layout-dashboard" title="No project selected" subtitle="Use the sidebar to create your first project"/>
    </div>
  )
  if (tLoad) return <div className="p-6"><Spinner/></div>

  const total    = tasks.length
  const complete = tasks.filter(t => t.status === 'complete').length
  const inProg   = tasks.filter(t => t.status === 'inprogress').length
  const blocked  = tasks.filter(t => t.status === 'blocked').length
  const todo     = tasks.filter(t => t.status === 'todo').length
  const pct      = total ? Math.round((complete / total) * 100) : 0
  const overdue  = tasks.filter(t => t.due_date && new Date(t.due_date) < new Date() && t.status !== 'complete')
  const upcoming = tasks.filter(t => t.due_date && new Date(t.due_date) >= new Date() && t.status !== 'complete')
    .sort((a, b) => new Date(a.due_date) - new Date(b.due_date)).slice(0, 5)

  // Phase breakdown
  const PHASES = ['Structural', 'Design', 'Finishing', 'MEP', 'Envelope', 'Admin']
  const phaseData = PHASES.map(ph => ({
    label: ph,
    total: tasks.filter(t => t.phase === ph).length,
    done:  tasks.filter(t => t.phase === ph && t.status === 'complete').length,
  })).filter(p => p.total > 0)

  // Donut segments for task status
  const statusSegments = [
    { label: 'Complete',    value: complete, color: '#2ecc71' },
    { label: 'In Progress', value: inProg,   color: '#c17f24' },
    { label: 'Blocked',     value: blocked,  color: '#e74c3c' },
    { label: 'To Do',       value: todo,     color: '#444' },
  ]

  // Priority breakdown
  const priorities = ['High', 'Medium', 'Low']
  const priorityColors = { High: '#e74c3c', Medium: '#c17f24', Low: '#3b82f6' }

  // Workload per assignee
  const assigneeMap = {}
  tasks.forEach(t => {
    const name = t.assignee?.full_name || 'Unassigned'
    if (!assigneeMap[name]) assigneeMap[name] = { total: 0, done: 0, color: t.assignee?.avatar_color || '#555' }
    assigneeMap[name].total++
    if (t.status === 'complete') assigneeMap[name].done++
  })
  const assigneeList = Object.entries(assigneeMap).sort((a, b) => b[1].total - a[1].total).slice(0, 6)

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-medium text-white">
            Welcome back{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''} 👋
          </h2>
          <p className="text-zinc-500 text-sm mt-0.5">{currentProject.name}{currentProject.location ? ` · ${currentProject.location}` : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Today</p>
          <p className="text-sm text-zinc-300">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </div>

      {/* Sub-projects rollup */}
      <SubProjectsCard subProjects={subProjects} currentProject={currentProject} setCurrentProject={setCurrentProject}/>

      {/* KPI Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { key: 'completion', label: 'Completion',    val: `${pct}%`,          sub: `${complete} of ${total} tasks`,   color: 'text-gold-400', showBar: true,
            title: 'Completed tasks', items: tasks.filter(t => t.status === 'complete'), emptyText: 'No completed tasks yet' },
          { key: 'inprogress', label: 'In Progress',    val: inProg,             sub: `${blocked} blocked`,              color: 'text-white',
            title: 'Tasks in progress', items: tasks.filter(t => t.status === 'inprogress'), emptyText: 'No tasks in progress' },
          { key: 'overdue',    label: 'Overdue',        val: overdue.length,     sub: 'need immediate attention',        color: overdue.length ? 'text-red-400' : 'text-white',
            title: 'Overdue tasks', items: overdue, emptyText: 'No overdue tasks' },
          { key: 'delayed',    label: 'Delayed items',  val: materials.filter(m => m.status === 'delayed').length, sub: 'materials at risk', color: materials.some(m => m.status === 'delayed') ? 'text-amber-400' : 'text-white',
            title: 'Delayed materials', items: materials.filter(m => m.status === 'delayed'), emptyText: 'No delayed materials' },
        ].map(s => (
          <Card key={s.label} className="p-4" onClick={() => setActiveKPI(s)}>
            <p className="text-[10px] text-zinc-600 uppercase tracking-wide mb-2">{s.label}</p>
            <p className={`font-display text-3xl font-medium leading-none ${s.color}`}>{s.val}</p>
            <p className="text-[11px] text-zinc-600 mt-1.5">{s.sub}</p>
            {s.showBar && <ProgressBar value={pct} className="mt-3"/>}
          </Card>
        ))}
      </div>

      <KPIDetailModal kpi={activeKPI} onClose={() => setActiveKPI(null)}/>

      {/* Row 2: Donut + Phase bars (now with %) + Priority */}
      <div className="grid grid-cols-3 gap-4">
        {/* Status donut */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Task status</h3>
          {total === 0
            ? <p className="text-xs text-zinc-600 text-center py-4">No tasks yet</p>
            : (
              <div className="flex items-center gap-4">
                <div className="relative flex-shrink-0">
                  <DonutChart segments={statusSegments} size={88} stroke={16}/>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-lg font-bold text-white leading-none">{pct}%</p>
                    <p className="text-[9px] text-zinc-500">done</p>
                  </div>
                </div>
                <div className="flex-1 space-y-1.5">
                  {statusSegments.filter(s => s.value > 0).map(s => (
                    <div key={s.label} className="flex items-center gap-2 text-xs">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.color }}/>
                      <span className="text-zinc-400 flex-1">{s.label}</span>
                      <span className="text-zinc-300 font-semibold">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          }
        </Card>

        {/* Phase breakdown — now shows percentage */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Progress by phase</h3>
          {phaseData.length === 0
            ? <p className="text-xs text-zinc-600 text-center py-4">No tasks yet</p>
            : phaseData.map(ph => (
                <PhaseProgressBar
                  key={ph.label}
                  phase={ph.label}
                  done={ph.done}
                  total={ph.total}
                  color={PHASE_COLORS[ph.label] || '#c17f24'}
                />
              ))
          }
        </Card>

        {/* Priority breakdown */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Tasks by priority</h3>
          {total === 0
            ? <p className="text-xs text-zinc-600 text-center py-4">No tasks yet</p>
            : (
              <>
                {priorities.map(p => {
                  const count = tasks.filter(t => t.priority === p).length
                  return (
                    <HBar key={p} label={p} value={count} max={total} color={priorityColors[p]}/>
                  )
                })}
                <div className="mt-3 pt-3 border-t border-zinc-800">
                  <p className="text-[10px] text-zinc-600 uppercase tracking-wide mb-2">Overdue by priority</p>
                  {priorities.map(p => {
                    const count = overdue.filter(t => t.priority === p).length
                    if (!count) return null
                    return (
                      <div key={p} className="flex items-center gap-2 text-xs mb-1">
                        <div className="w-2 h-2 rounded-full" style={{ background: priorityColors[p] }}/>
                        <span className="text-zinc-400 flex-1">{p}</span>
                        <span className="text-red-400 font-semibold">{count} overdue</span>
                      </div>
                    )
                  })}
                  {overdue.length === 0 && <p className="text-xs text-green-500">✓ No overdue tasks</p>}
                </div>
              </>
            )
          }
        </Card>
      </div>

      {/* Row 3: Workload + Activity + Deadlines */}
      <div className="grid grid-cols-3 gap-4">
        {/* Team workload */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Team workload</h3>
          {assigneeList.length === 0
            ? <p className="text-xs text-zinc-600 text-center py-4">No tasks assigned</p>
            : assigneeList.map(([name, data]) => (
                <div key={name} className="flex items-center gap-3 mb-3 last:mb-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-black flex-shrink-0"
                    style={{ background: data.color }}>
                    {name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-xs mb-0.5">
                      <span className="text-zinc-300 truncate">{name}</span>
                      <span className="text-zinc-500 flex-shrink-0 ml-1">{data.done}/{data.total}</span>
                    </div>
                    <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all"
                        style={{ width: `${data.total ? (data.done / data.total) * 100 : 0}%`, background: data.color }}/>
                    </div>
                  </div>
                </div>
              ))
          }
        </Card>

        {/* Activity feed */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Recent activity</h3>
          {activity.length === 0
            ? <p className="text-xs text-zinc-600 text-center py-6">No activity yet — start creating tasks</p>
            : (
              <div className="space-y-3">
                {activity.slice(0, 7).map(a => (
                  <div key={a.id} className="flex gap-2.5 items-start">
                    <Avatar initials={a.user?.initials || '?'} color={a.user?.avatar_color || '#c17f24'} size={22}/>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-zinc-300 leading-snug">
                        <span className="font-medium text-white">{a.user?.full_name || 'Someone'}</span>{' '}{a.action}
                      </p>
                      <p className="text-[10px] text-zinc-600 mt-0.5">
                        {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )
          }
        </Card>

        {/* Upcoming deadlines */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Upcoming deadlines</h3>
          {upcoming.length === 0
            ? <p className="text-xs text-zinc-600 text-center py-6">No upcoming deadlines</p>
            : (
              <div className="space-y-2">
                {upcoming.map(t => (
                  <div key={t.id} className="flex items-center justify-between py-2 border-b border-zinc-800 last:border-0">
                    <div className="min-w-0 mr-3">
                      <p className="text-xs font-medium text-white truncate">{t.title}</p>
                      <p className="text-[10px] text-zinc-500">{t.phase} · {t.assignee?.full_name || 'Unassigned'}</p>
                      {t.start_date && (
                        <p className="text-[10px] text-zinc-600 flex items-center gap-1 mt-0.5">
                          <i className="ti ti-calendar-event text-[9px]"/>
                          Starts {t.start_date}
                        </p>
                      )}
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                      t.status === 'blocked' ? 'bg-amber-950/50 text-amber-400 border-amber-900/50' : 'bg-blue-950/50 text-blue-400 border-blue-900/50'
                    }`}>{t.due_date}</span>
                  </div>
                ))}
              </div>
            )
          }
        </Card>
      </div>

      {/* Row 4: Filter card (full width) */}
      <FilterCard tasks={tasks}/>

      {/* Blocked tasks warning */}
      {blocked > 0 && (
        <Card className="p-4 border-amber-900/40 bg-amber-950/10">
          <div className="flex items-center gap-3">
            <i className="ti ti-alert-triangle text-amber-400 text-xl flex-shrink-0"/>
            <div>
              <p className="text-sm font-medium text-amber-400">{blocked} task{blocked > 1 ? 's are' : ' is'} blocked by dependencies</p>
              <p className="text-xs text-zinc-500 mt-0.5">Go to Board view to see which tasks are blocking progress</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
