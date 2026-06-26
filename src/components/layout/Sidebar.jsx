import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useProjects, createProject, deleteProject, useSubProjects, createSubProject, deleteSubProject } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { useProject } from '../../context/ProjectContext'
import { Avatar, showToast } from '../ui'

const NAV_ALL = [
  { to:'/dashboard', icon:'layout-dashboard', label:'Dashboard' },
  { to:'/board',     icon:'layout-kanban',    label:'Board' },
  { to:'/timeline',  icon:'timeline',         label:'Timeline' },
  { to:'/dpr',       icon:'camera',           label:'Daily Reports' },
  { to:'/files',     icon:'files',            label:'Drawings & Files' },
  { to:'/materials', icon:'package',          label:'Materials & BOQ' },
  { to:'/team',      icon:'users',            label:'Team & Access' },
]

// Clients only see these three nav items
const NAV_CLIENT = [
  { to:'/dashboard', icon:'layout-dashboard', label:'Dashboard' },
  { to:'/board',     icon:'layout-kanban',    label:'Board' },
  { to:'/timeline',  icon:'timeline',         label:'Timeline' },
]

function SubProjectRow({ sub, currentProject, setCurrentProject, onClose, onDelete, isPrincipal }) {
  return (
    <div
      onClick={() => { setCurrentProject({ ...sub, myRole: currentProject.myRole, canViewFinancials: currentProject.canViewFinancials, canManageTasks: currentProject.canManageTasks }); onClose?.() }}
      className={`group flex items-center gap-2 pl-8 pr-2 py-2 mx-1.5 rounded-lg text-[11px] cursor-pointer transition-all ${currentProject?.id === sub.id ? 'bg-gold-500/10 text-gold-400' : 'text-zinc-600 hover:bg-zinc-800 hover:text-zinc-300'}`}
    >
      <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: sub.color }}/>
      <span className="flex-1 truncate">{sub.name}{sub.location ? ` — ${sub.location}` : ''}</span>
      {isPrincipal && (
        <button onClick={e => { e.stopPropagation(); onDelete(sub.id, sub.name) }}
          className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all p-0.5">
          <i className="ti ti-trash text-[10px]"/>
        </button>
      )}
    </div>
  )
}

function ProjectRow({ p, currentProject, setCurrentProject, onClose, onDelete, refetch, isPrincipal }) {
  const [expanded, setExpanded]   = useState(false)
  const [showNew, setShowNew]     = useState(false)
  const [newName, setNewName]     = useState('')
  const [newLoc, setNewLoc]       = useState('')
  const [creating, setCreating]   = useState(false)
  const { user } = useAuth()
  const { subProjects, refetch: refetchSubs } = useSubProjects(p.id)

  const isActive = currentProject?.id === p.id || subProjects.some(s => s.id === currentProject?.id)

  async function handleCreateSub() {
    if (!newName.trim()) return
    setCreating(true)
    try {
      const colors = ['#c17f24','#e8b84b','#a06518','#d4a843','#b8860b']
      const color = colors[Math.floor(Math.random() * colors.length)]
      await createSubProject({ name: newName, location: newLoc, color, parentProjectId: p.id }, user.id)
      setNewName(''); setNewLoc(''); setShowNew(false)
      await refetchSubs()
      setExpanded(true)
      showToast(`✓ Sub-project "${newName}" created`, 'success')
    } catch(e) { showToast(e.message, 'error') }
    finally { setCreating(false) }
  }

  async function handleDeleteSub(id, name) {
    if (!confirm(`Delete sub-project "${name}"? This cannot be undone.`)) return
    try {
      await deleteSubProject(id)
      if (currentProject?.id === id) setCurrentProject(null)
      await refetchSubs()
      showToast('Sub-project deleted', 'default')
    } catch(e) { showToast(e.message, 'error') }
  }

  return (
    <>
      <div
        onClick={() => { setCurrentProject(p); onClose?.() }}
        className={`group flex items-center gap-2 px-3 py-2.5 mx-1.5 rounded-lg text-[12px] cursor-pointer transition-all ${isActive ? 'bg-gold-500/10 text-gold-400' : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'}`}
      >
        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.color }}/>
        <span className="flex-1 truncate">{p.name}{p.location ? ` — ${p.location}` : ''}</span>

        {/* Expand toggle (only if sub-projects exist or principal) */}
        {(subProjects.length > 0 || isPrincipal) && (
          <button
            onClick={e => { e.stopPropagation(); setExpanded(v => !v) }}
            className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-white transition-all p-0.5"
            title={expanded ? 'Collapse' : 'Expand sub-projects'}
          >
            <i className={`ti ti-chevron-${expanded ? 'up' : 'down'} text-[10px]`}/>
          </button>
        )}

        {isPrincipal && (
          <button onClick={e => { e.stopPropagation(); onDelete(e, p.id, p.name) }}
            className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all p-0.5">
            <i className="ti ti-trash text-xs"/>
          </button>
        )}
      </div>

      {/* Sub-projects */}
      {expanded && (
        <div className="mb-0.5">
          {subProjects.map(sub => (
            <SubProjectRow
              key={sub.id}
              sub={sub}
              currentProject={currentProject}
              setCurrentProject={setCurrentProject}
              onClose={onClose}
              onDelete={handleDeleteSub}
              isPrincipal={isPrincipal}
            />
          ))}

          {/* Add sub-project */}
          {isPrincipal && (
            showNew ? (
              <div className="mx-4 mt-1 mb-1 p-2 bg-zinc-800 rounded-lg border border-zinc-700">
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateSub()}
                  placeholder="Sub-project name" autoFocus
                  className="w-full bg-zinc-900 text-white text-xs rounded-md px-2 py-1.5 mb-1 outline-none border border-zinc-700 focus:border-gold-500 placeholder:text-zinc-600"/>
                <input value={newLoc} onChange={e => setNewLoc(e.target.value)}
                  placeholder="Location (optional)"
                  className="w-full bg-zinc-900 text-white text-xs rounded-md px-2 py-1.5 mb-1 outline-none border border-zinc-700 focus:border-gold-500 placeholder:text-zinc-600"/>
                <div className="flex gap-1">
                  <button onClick={handleCreateSub} disabled={creating}
                    className="flex-1 bg-gold-500 hover:bg-gold-400 text-black text-[10px] font-semibold rounded-md py-1 disabled:opacity-50">
                    {creating ? 'Creating…' : 'Create'}
                  </button>
                  <button onClick={() => setShowNew(false)}
                    className="flex-1 bg-zinc-700 text-zinc-300 text-[10px] rounded-md py-1 hover:bg-zinc-600">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowNew(true)}
                className="flex items-center gap-1.5 pl-8 pr-2 py-1.5 mx-1.5 rounded-lg text-[11px] text-zinc-600 hover:text-gold-400 transition-all w-[calc(100%-12px)]">
                <i className="ti ti-plus text-[10px]"/> Add sub-project
              </button>
            )
          )}
        </div>
      )}
    </>
  )
}

export default function Sidebar({ open, onClose }) {
  const { user, profile, signOut } = useAuth()
  const { projects, refetch }      = useProjects(user?.id)
  const { currentProject, setCurrentProject } = useProject()
  const navigate = useNavigate()
  const [showNew, setShowNew]   = useState(false)
  const [newName, setNewName]   = useState('')
  const [newLoc, setNewLoc]     = useState('')
  const [creating, setCreating] = useState(false)

  const isClient    = profile?.role === 'client' || currentProject?.myRole === 'client'
  const isPrincipal = currentProject?.myRole === 'principal'
  const NAV = isClient ? NAV_CLIENT : NAV_ALL

  // Top-level projects only (no parent)
  const rootProjects = projects.filter(p => !p.parent_project_id)

  async function handleCreate() {
    if (!newName.trim()) return
    setCreating(true)
    try {
      const colors = ['#c17f24','#e8b84b','#a06518','#d4a843','#b8860b']
      const color = colors[Math.floor(Math.random() * colors.length)]
      const p = await createProject({ name: newName, location: newLoc, color }, user.id)
      setCurrentProject({ ...p, myRole: 'principal', canViewFinancials: true, canManageTasks: true })
      setNewName(''); setNewLoc(''); setShowNew(false)
      await refetch()
      showToast(`✓ Project "${newName}" created`, 'success')
    } catch(e) { showToast(e.message, 'error') }
    finally { setCreating(false) }
  }

  async function handleDelete(e, id, name) {
    e.stopPropagation()
    if (!confirm(`Delete project "${name}"? This cannot be undone.`)) return
    try {
      await deleteProject(id)
      if (currentProject?.id === id) setCurrentProject(null)
      await refetch()
      showToast('Project deleted', 'default')
    } catch(e) { showToast(e.message, 'error') }
  }

  function handleNav(to) {
    navigate(to)
    onClose?.()
  }

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={onClose}/>
      )}

      <aside className={`
        fixed top-0 left-0 h-full z-40 w-64
        bg-zinc-900 border-r border-zinc-800
        flex flex-col overflow-y-auto
        transition-transform duration-300 ease-in-out
        lg:relative lg:translate-x-0 lg:w-56 lg:z-auto lg:flex-shrink-0
        ${open ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Logo */}
        <div className="px-4 py-5 border-b border-zinc-800 flex items-start justify-between">
          <div>
            <div className="font-display text-lg font-medium text-white tracking-tight">Peaks & Plans</div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="w-4 h-px bg-gold-500"/>
              <div className="text-[9px] text-zinc-600 uppercase tracking-widest">Construction PM</div>
            </div>
          </div>
          <button onClick={onClose} className="lg:hidden text-zinc-500 hover:text-white p-1 -mr-1 transition-colors">
            <i className="ti ti-x text-base"/>
          </button>
        </div>

        {/* Nav */}
        <nav className="py-2 border-b border-zinc-800">
          <p className="px-4 pt-2 pb-1 text-[9px] uppercase tracking-widest text-zinc-600 font-semibold">Navigation</p>
          {NAV.map(item => (
            <NavLink key={item.to} to={item.to} onClick={() => onClose?.()}
              className={({isActive}) =>
                `flex items-center gap-2 px-3 py-2.5 mx-1.5 rounded-lg text-[13px] transition-all ${isActive ? 'bg-gold-500/10 text-gold-400 font-medium' : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'}`}>
              <i className={`ti ti-${item.icon} text-sm flex-shrink-0`}/>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Projects */}
        <div className="flex-1 py-2 overflow-y-auto">
          <p className="px-4 pt-2 pb-1 text-[9px] uppercase tracking-widest text-zinc-600 font-semibold">Projects</p>

          {rootProjects.map(p => (
            <ProjectRow
              key={p.id}
              p={p}
              currentProject={currentProject}
              setCurrentProject={setCurrentProject}
              onClose={onClose}
              onDelete={handleDelete}
              refetch={refetch}
              isPrincipal={p.myRole === 'principal'}
            />
          ))}

          {/* Only non-clients can create new projects */}
          {!isClient && (
            showNew ? (
              <div className="mx-2 mt-1 p-2.5 bg-zinc-800 rounded-lg border border-zinc-700">
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  placeholder="Project name" autoFocus
                  className="w-full bg-zinc-900 text-white text-xs rounded-md px-2 py-2 mb-1.5 outline-none border border-zinc-700 focus:border-gold-500 placeholder:text-zinc-600"/>
                <input value={newLoc} onChange={e => setNewLoc(e.target.value)}
                  placeholder="Location (optional)"
                  className="w-full bg-zinc-900 text-white text-xs rounded-md px-2 py-2 mb-1.5 outline-none border border-zinc-700 focus:border-gold-500 placeholder:text-zinc-600"/>
                <div className="flex gap-1.5">
                  <button onClick={handleCreate} disabled={creating}
                    className="flex-1 bg-gold-500 hover:bg-gold-400 text-black text-xs font-semibold rounded-md py-1.5 disabled:opacity-50 transition-colors">
                    {creating ? 'Creating…' : 'Create'}
                  </button>
                  <button onClick={() => setShowNew(false)}
                    className="flex-1 bg-zinc-700 text-zinc-300 text-xs rounded-md py-1.5 hover:bg-zinc-600 transition-colors">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowNew(true)}
                className="flex items-center gap-2 px-3 py-2.5 mx-1.5 rounded-lg text-[12px] text-zinc-600 hover:text-gold-400 transition-all w-[calc(100%-12px)]">
                <i className="ti ti-plus text-xs"/> New project
              </button>
            )
          )}
        </div>

        {/* User */}
        <div className="p-2 border-t border-zinc-800">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-zinc-800 transition-colors group">
            <Avatar initials={profile?.initials || '?'} color={profile?.avatar_color || '#c17f24'} size={30}/>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-white font-medium truncate">{profile?.full_name || 'Loading…'}</p>
              <p className="text-[10px] text-zinc-500 capitalize truncate">{profile?.role?.replace(/_/g, ' ') || '—'}</p>
            </div>
            <button onClick={signOut} title="Sign out"
              className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all">
              <i className="ti ti-logout text-sm"/>
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
