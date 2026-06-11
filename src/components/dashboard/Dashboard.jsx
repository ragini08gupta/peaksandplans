import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { useActivity, useMaterials } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Avatar, ProgressBar, Spinner, Empty } from '../ui'
import { formatDistanceToNow } from 'date-fns'

export default function Dashboard() {
  const { currentProject }        = useProject()
  const { profile }               = useAuth()
  const { tasks, loading: tLoad } = useTasks()
  const { items: activity }       = useActivity(currentProject?.id)
  const { materials }             = useMaterials(currentProject?.id)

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
  const complete = tasks.filter(t=>t.status==='complete').length
  const inProg   = tasks.filter(t=>t.status==='inprogress').length
  const blocked  = tasks.filter(t=>t.status==='blocked').length
  const pct      = total ? Math.round((complete/total)*100) : 0
  const overdue  = tasks.filter(t=>t.due_date && new Date(t.due_date)<new Date() && t.status!=='complete')
  const upcoming = tasks.filter(t=>t.due_date && new Date(t.due_date)>=new Date() && t.status!=='complete')
    .sort((a,b)=>new Date(a.due_date)-new Date(b.due_date)).slice(0,5)

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-medium text-white">
            Welcome back{profile?.full_name?`, ${profile.full_name.split(' ')[0]}`:''} 👋
          </h2>
          <p className="text-zinc-500 text-sm mt-0.5">{currentProject.name}{currentProject.location?` · ${currentProject.location}`:''}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Today</p>
          <p className="text-sm text-zinc-300">{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          {label:'Completion',  val:`${pct}%`,    sub:`${complete} of ${total} tasks`,     color:'text-gold-400',  showBar:true},
          {label:'In progress', val:inProg,        sub:`${blocked} blocked`,                color:'text-white'},
          {label:'Overdue',     val:overdue.length, sub:'need immediate attention',         color:overdue.length?'text-red-400':'text-white'},
          {label:'Delayed items',val:materials.filter(m=>m.status==='delayed').length, sub:'materials at risk', color:materials.some(m=>m.status==='delayed')?'text-amber-400':'text-white'},
        ].map(s=>(
          <Card key={s.label} className="p-4">
            <p className="text-[10px] text-zinc-600 uppercase tracking-wide mb-2">{s.label}</p>
            <p className={`font-display text-3xl font-medium leading-none ${s.color}`}>{s.val}</p>
            <p className="text-[11px] text-zinc-600 mt-1.5">{s.sub}</p>
            {s.showBar && <ProgressBar value={pct} className="mt-3"/>}
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Activity feed */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Recent activity</h3>
          {activity.length===0
            ? <p className="text-xs text-zinc-600 text-center py-6">No activity yet — start creating tasks</p>
            : <div className="space-y-3">
                {activity.slice(0,8).map(a=>(
                  <div key={a.id} className="flex gap-2.5 items-start">
                    <Avatar initials={a.user?.initials||'?'} color={a.user?.avatar_color||'#c17f24'} size={22}/>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-zinc-300 leading-snug">
                        <span className="font-medium text-white">{a.user?.full_name||'Someone'}</span>{' '}{a.action}
                      </p>
                      <p className="text-[10px] text-zinc-600 mt-0.5">
                        {formatDistanceToNow(new Date(a.created_at),{addSuffix:true})}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
          }
        </Card>

        {/* Upcoming deadlines */}
        <Card className="p-4">
          <h3 className="font-display text-sm font-medium text-white mb-4">Upcoming deadlines</h3>
          {upcoming.length===0
            ? <p className="text-xs text-zinc-600 text-center py-6">No upcoming deadlines</p>
            : <div className="space-y-2">
                {upcoming.map(t=>(
                  <div key={t.id} className="flex items-center justify-between py-2 border-b border-zinc-800 last:border-0">
                    <div className="min-w-0 mr-3">
                      <p className="text-xs font-medium text-white truncate">{t.title}</p>
                      <p className="text-[10px] text-zinc-500">{t.phase} · {t.assignee?.full_name||'Unassigned'}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                      t.status==='blocked' ? 'bg-amber-950/50 text-amber-400 border-amber-900/50' : 'bg-blue-950/50 text-blue-400 border-blue-900/50'
                    }`}>{t.due_date}</span>
                  </div>
                ))}
              </div>
          }
        </Card>
      </div>

      {/* Blocked tasks warning */}
      {blocked > 0 && (
        <Card className="p-4 border-amber-900/40 bg-amber-950/10">
          <div className="flex items-center gap-3">
            <i className="ti ti-alert-triangle text-amber-400 text-xl flex-shrink-0"/>
            <div>
              <p className="text-sm font-medium text-amber-400">{blocked} task{blocked>1?'s are':' is'} blocked by dependencies</p>
              <p className="text-xs text-zinc-500 mt-0.5">Go to Board view to see which tasks are blocking progress</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
