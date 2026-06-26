import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useProject } from '../../context/ProjectContext'
import { Avatar } from '../ui'
import { useAuth } from '../../context/AuthContext'
import { useTasks } from '../../context/TasksContext'
import ImportExcelModal, { exportTasksToExcel } from '../import/ImportExcel'

const TITLES = {
  '/dashboard':'Dashboard', '/board':'Task Board', '/timeline':'Timeline',
  '/dpr':'Daily Reports', '/files':'Drawings & Files',
  '/materials':'Materials & BOQ', '/team':'Team & Access', '/settings':'Settings'
}

export default function Topbar({ onNewTask, onMenuOpen }) {
  const { pathname }       = useLocation()
  const { currentProject } = useProject()
  const { profile }        = useAuth()
  const { tasks, refetch } = useTasks()
  const [showImport, setShowImport] = useState(false)
  const [showMore, setShowMore]     = useState(false)

  const showTaskActions = pathname === '/board' || pathname === '/timeline'

  return (
    <>
      <header className="bg-zinc-900 border-b border-zinc-800 flex items-center px-4 gap-3 flex-shrink-0" style={{height:52}}>

        {/* Hamburger — mobile only */}
        <button onClick={onMenuOpen}
          className="lg:hidden text-zinc-400 hover:text-white p-1 -ml-1 transition-colors flex-shrink-0">
          <i className="ti ti-menu-2 text-xl"/>
        </button>

        {/* Title */}
        <div className="flex-1 min-w-0">
          <h1 className="font-display text-[15px] font-medium text-white leading-tight truncate">
            {TITLES[pathname] || 'Peaks & Plans'}
          </h1>
          {currentProject && (
            <p className="text-[11px] text-zinc-600 leading-tight truncate hidden sm:block">
              {currentProject.name}{currentProject.location ? ` — ${currentProject.location}` : ''}
            </p>
          )}
        </div>

        {/* Live badge */}
        <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-green-400 bg-green-950/50 border border-green-900/50 px-2.5 py-1 rounded-full flex-shrink-0">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"/>
          <span className="hidden md:inline">Live</span>
        </div>

        {/* Desktop: Import/Export + New Task */}
        {showTaskActions && currentProject && (
          <div className="hidden md:flex items-center gap-2">
            <button onClick={() => exportTasksToExcel(tasks, currentProject.name)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 text-xs rounded-lg transition-colors">
              <i className="ti ti-table-export text-xs"/>
              <span className="hidden lg:inline">Export</span>
            </button>
            <button onClick={() => setShowImport(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 text-xs rounded-lg transition-colors">
              <i className="ti ti-table-import text-xs"/>
              <span className="hidden lg:inline">Import</span>
            </button>
          </div>
        )}

        {pathname === '/board' && (
          <button onClick={onNewTask}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-black text-xs font-semibold rounded-lg transition-colors flex-shrink-0">
            <i className="ti ti-plus"/>
            <span className="hidden sm:inline">New Task</span>
          </button>
        )}

        {/* Mobile: more menu (Import/Export) */}
        {showTaskActions && currentProject && (
          <div className="relative md:hidden">
            <button onClick={() => setShowMore(v => !v)}
              className="text-zinc-400 hover:text-white p-1.5 transition-colors">
              <i className="ti ti-dots-vertical text-base"/>
            </button>
            {showMore && (
              <div className="absolute right-0 top-full mt-1 bg-zinc-800 border border-zinc-700 rounded-xl overflow-hidden z-50 shadow-xl min-w-[140px]"
                onBlur={() => setShowMore(false)}>
                <button onClick={() => { exportTasksToExcel(tasks, currentProject.name); setShowMore(false) }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-zinc-300 hover:bg-zinc-700 transition-colors">
                  <i className="ti ti-table-export text-xs"/> Export Excel
                </button>
                <button onClick={() => { setShowImport(true); setShowMore(false) }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-zinc-300 hover:bg-zinc-700 transition-colors">
                  <i className="ti ti-table-import text-xs"/> Import Excel
                </button>
              </div>
            )}
          </div>
        )}

        <Avatar initials={profile?.initials || '?'} color={profile?.avatar_color || '#c17f24'} size={28}/>
      </header>

      <ImportExcelModal open={showImport} onClose={() => setShowImport(false)} refetch={refetch}/>
    </>
  )
}
