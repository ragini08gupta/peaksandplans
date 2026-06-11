import { useLocation } from 'react-router-dom'
import { useProject } from '../../context/ProjectContext'
import { Avatar } from '../ui'
import { useAuth } from '../../context/AuthContext'

const TITLES = {
  '/dashboard':'Dashboard','/board':'Task Board','/timeline':'Timeline',
  '/dpr':'Daily Reports','/files':'Drawings & Files',
  '/materials':'Materials & BOQ','/team':'Team & Access','/settings':'Settings'
}

export default function Topbar({ onNewTask }) {
  const { pathname }   = useLocation()
  const { currentProject } = useProject()
  const { profile }    = useAuth()

  return (
    <header className="h-13 bg-zinc-900 border-b border-zinc-800 flex items-center px-5 gap-3 flex-shrink-0" style={{height:52}}>
      <div>
        <h1 className="font-display text-[15px] font-medium text-white leading-tight">{TITLES[pathname]||'Peaks & Plans'}</h1>
        {currentProject && <p className="text-[11px] text-zinc-600 leading-tight">{currentProject.name}{currentProject.location?` — ${currentProject.location}`:''}</p>}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-1.5 text-[10px] text-green-400 bg-green-950/50 border border-green-900/50 px-2.5 py-1 rounded-full">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"/>Live
        </div>
        {pathname==='/board' && (
          <button onClick={onNewTask}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-black text-xs font-semibold rounded-lg transition-colors">
            <i className="ti ti-plus"/> New Task
          </button>
        )}
        <Avatar initials={profile?.initials||'?'} color={profile?.avatar_color||'#c17f24'} size={28}/>
      </div>
    </header>
  )
}
